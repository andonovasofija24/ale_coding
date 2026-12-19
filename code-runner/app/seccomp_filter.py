"""
A system-call filter (seccomp) for the student's program while it runs: the inner wall inside the sandbox.

The container already has no internet, but it shares the internal network with the backend and the SQL sandbox, so a
student program could otherwise open a TCP connection to them (try passwords on PostgreSQL, call the API, scan
ports). With this filter the running program:
  - cannot create network sockets (only AF_UNIX, which some runtimes use internally: .NET, Node.js);
  - cannot use the kernel interfaces that are used to escape sandboxes or to spy on other processes:
    ptrace and process_vm_*, mount / unshare / setns / chroot, keyctl, bpf, userfaultfd, perf_event_open,
    io_uring, kernel modules, kexec, reboot, swap, acct, syslog.
A forbidden call fails with EPERM / EACCES (the program sees an ordinary error); everything else runs as before.

The filter is compiled ONCE in the runner (libseccomp, through ctypes: no extra Python package) and exported as a
BPF program; the child process only calls prctl() with that ready buffer — no allocation after fork, which is
safe in the multi-threaded runner. If libseccomp is missing (local development), the runner logs it and runs
without the filter; once it is built, failing to apply it in a child stops that run (fail closed).
"""
import ctypes
import ctypes.util
import errno
import logging
import os
import tempfile

log = logging.getLogger("runner.seccomp")

SCMP_ACT_ALLOW = 0x7FFF0000
SCMP_CMP_NE = 1
AF_UNIX = 1
PR_SET_NO_NEW_PRIVS = 38
PR_SET_SECCOMP = 22
SECCOMP_MODE_FILTER = 2

# Escape / spying interfaces: denied outright (most are also refused by Docker's default profile: defence in depth)
DENIED = [
    "ptrace", "process_vm_readv", "process_vm_writev", "kcmp",
    "mount", "umount2", "unshare", "setns", "chroot", "pivot_root", "open_tree", "move_mount", "fsopen", "fsmount",
    "keyctl", "add_key", "request_key",
    "bpf", "userfaultfd", "perf_event_open",
    "io_uring_setup", "io_uring_enter", "io_uring_register",
    "init_module", "finit_module", "delete_module", "kexec_load", "kexec_file_load",
    "reboot", "swapon", "swapoff", "acct", "syslog", "quotactl",
]


def _act_errno(code: int) -> int:
    return 0x00050000 | (code & 0xFFFF)


class _ArgCmp(ctypes.Structure):
    _fields_ = [("arg", ctypes.c_uint), ("op", ctypes.c_int), ("datum_a", ctypes.c_uint64), ("datum_b", ctypes.c_uint64)]


class _SockFprog(ctypes.Structure):
    _fields_ = [("len", ctypes.c_ushort), ("filter", ctypes.c_void_p)]


_libc = ctypes.CDLL(None, use_errno=True)
_prog: _SockFprog | None = None
_buf = None          # keeps the BPF instructions alive for the children


def _build() -> bytes | None:
    name = ctypes.util.find_library("seccomp")
    if not name:
        log.warning("libseccomp not found: student programs run without the system-call filter")
        return None
    lib = ctypes.CDLL(name)
    lib.seccomp_init.restype = ctypes.c_void_p
    lib.seccomp_init.argtypes = [ctypes.c_uint32]
    lib.seccomp_syscall_resolve_name.argtypes = [ctypes.c_char_p]
    lib.seccomp_rule_add_array.argtypes = [ctypes.c_void_p, ctypes.c_uint32, ctypes.c_int, ctypes.c_uint,
                                           ctypes.POINTER(_ArgCmp)]
    lib.seccomp_export_bpf.argtypes = [ctypes.c_void_p, ctypes.c_int]
    lib.seccomp_release.argtypes = [ctypes.c_void_p]
    ctx = lib.seccomp_init(SCMP_ACT_ALLOW)
    if not ctx:
        return None
    try:
        # socket(domain != AF_UNIX, ...) -> EACCES
        sock = lib.seccomp_syscall_resolve_name(b"socket")
        cmp = (_ArgCmp * 1)(_ArgCmp(0, SCMP_CMP_NE, AF_UNIX, 0))
        if sock >= 0 and lib.seccomp_rule_add_array(ctx, _act_errno(errno.EACCES), sock, 1, cmp) != 0:
            return None
        for call in DENIED:
            nr = lib.seccomp_syscall_resolve_name(call.encode())
            if nr < 0:      # not on this architecture / libseccomp too old for it
                continue
            lib.seccomp_rule_add_array(ctx, _act_errno(errno.EPERM), nr, 0, None)
        with tempfile.TemporaryFile() as f:
            if lib.seccomp_export_bpf(ctx, f.fileno()) != 0:
                return None
            f.seek(0)
            return f.read()
    finally:
        lib.seccomp_release(ctx)


def init() -> bool:
    """Compile the filter (at start-up, in the runner process). True when student programs will be filtered."""
    global _prog, _buf
    try:
        bpf = _build()
    except Exception as e:      # never stop the runner because of the filter
        log.warning("could not build the system-call filter: %s", e)
        bpf = None
    if not bpf or len(bpf) % 8:
        return False
    _buf = ctypes.create_string_buffer(bpf, len(bpf))
    _prog = _SockFprog(len(bpf) // 8, ctypes.cast(_buf, ctypes.c_void_p))
    return True


def active() -> bool:
    return _prog is not None


def apply() -> None:
    """In the child, right before exec: from here on the filter holds for the program and all its children."""
    if _prog is None:
        return
    if _libc.prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) != 0:
        raise OSError(ctypes.get_errno(), "PR_SET_NO_NEW_PRIVS failed")
    if _libc.prctl(PR_SET_SECCOMP, SECCOMP_MODE_FILTER, ctypes.byref(_prog), 0, 0) != 0:
        raise OSError(ctypes.get_errno(), "seccomp filter failed")


if os.getenv("SANDBOX_SECCOMP", "1") != "0":
    init()
