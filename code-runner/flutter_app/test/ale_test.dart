import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ale_app/solution.dart';

void main() {
  testWidgets('ALE', (WidgetTester tester) async {
    await tester.pumpWidget(const MaterialApp(home: Counter()));
    await tester.tap(find.byIcon(Icons.add));
    await tester.pump();
    print(find.text('1').evaluate().length);
  });
}
