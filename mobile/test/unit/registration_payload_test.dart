import 'package:alarm_messenger/utils/registration_payload.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('parseRegistrationPayload', () {
    test('parses JSON payload', () {
      final p = parseRegistrationPayload(
        '{"serverUrl":"https://x.example","token":"abc-123"}',
      );
      expect(p.serverUrl, 'https://x.example');
      expect(p.registrationToken, 'abc-123');
    });

    test('parses pipe payload', () {
      final p = parseRegistrationPayload('https://h.test|tok-one');
      expect(p.serverUrl, 'https://h.test');
      expect(p.registrationToken, 'tok-one');
    });

    test('rejects empty', () {
      expect(() => parseRegistrationPayload(''), throwsFormatException);
    });

    test('rejects invalid pipe', () {
      expect(() => parseRegistrationPayload('only-url'), throwsFormatException);
    });

  });

  group('parseRegistrationHttpUrl', () {
    test('accepts register link', () {
      final u = parseRegistrationHttpUrl(
        'https://alarm.example/register?token=abc.def.ghi',
      );
      expect(u, isNotNull);
      expect(u!.queryParameters['token'], 'abc.def.ghi');
    });
  });

  group('registrationServerBase', () {
    String base(String url) => registrationServerBase(Uri.parse(url));

    test('returns origin for links at the root', () {
      expect(
        base('https://alarm.example/register?token=a.b.c'),
        'https://alarm.example',
      );
    });

    test('keeps path prefix and port', () {
      expect(
        base('https://host.example:8443/ff/alarm/register?token=a.b.c'),
        'https://host.example:8443/ff/alarm',
      );
    });

    test('strips only the last segment, case-insensitively', () {
      expect(
        base('https://host.example/register/Register?token=a.b.c'),
        'https://host.example/register',
      );
    });
  });

  group('looksLikeInviteJwt', () {
    test('detects three segments', () {
      expect(looksLikeInviteJwt('a.b.c'), isTrue);
      expect(looksLikeInviteJwt('nodots'), isFalse);
    });
  });
}
