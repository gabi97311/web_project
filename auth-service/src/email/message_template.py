reset_password_tempplate = """
<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Восстановление доступа</title>
    <style>
        body {
            margin: 0;
            padding: 24px 0;
            background-color: #f9fafb;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            color: #111827;
        }
        .container {
            max-width: 460px;
            margin: 0 auto;
            background-color: #ffffff;
            border: 1px solid #e5e7eb;
            border-radius: 12px;
            padding: 32px 24px;
        }
        .brand {
            font-size: 22px;
            font-weight: 700;
            color: #111827;
            margin-bottom: 20px;
        }
        .text {
            font-size: 15px;
            line-height: 1.5;
            color: #4b5563;
            margin-bottom: 24px;
        }
        .code-container {
            background-color: #fef2f2;
            border: 1px solid #fee2e2;
            border-radius: 8px;
            padding: 16px;
            text-align: center;
            margin-bottom: 24px;
        }
        .code {
            font-family: monospace;
            font-size: 32px;
            font-weight: 700;
            letter-spacing: 6px;
            color: #dc2626;
        }
        .note {
            font-size: 13px;
            color: #6b7280;
            line-height: 1.4;
            margin-bottom: 24px;
        }
        .footer {
            border-top: 1px solid #f3f4f6;
            padding-top: 16px;
            font-size: 12px;
            color: #9ca3af;
            text-align: center;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="brand">Qolqanat</div>
        <div class="text">
            Здравствуйте! Поступил запрос на сброс пароля от вашей учетной записи. Введите код для подтверждения операции:
        </div>
        <div class="code-container">
            <span class="code">{{ code }}</span>
        </div>
        <div class="note">
            Срок действия кода — 10 минут. Если вы не запрашивали смену пароля, немедленно проверьте безопасность учетной записи.
        </div>
        <div class="footer">
            &copy; 2026 Qolqanat. Все права защищены.
        </div>
    </div>
</body>
</html>
"""

verification = """<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Подтверждение почты</title>
    <style>
        body {
            margin: 0;
            padding: 24px 0;
            background-color: #f9fafb;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            color: #111827;
        }
        .container {
            max-width: 460px;
            margin: 0 auto;
            background-color: #ffffff;
            border: 1px solid #e5e7eb;
            border-radius: 12px;
            padding: 32px 24px;
        }
        .brand {
            font-size: 22px;
            font-weight: 700;
            color: #111827;
            margin-bottom: 20px;
        }
        .text {
            font-size: 15px;
            line-height: 1.5;
            color: #4b5563;
            margin-bottom: 24px;
        }
        .code-container {
            background-color: #f3f4f6;
            border-radius: 8px;
            padding: 16px;
            text-align: center;
            margin-bottom: 24px;
        }
        .code {
            font-family: monospace;
            font-size: 32px;
            font-weight: 700;
            letter-spacing: 6px;
            color: #2563eb;
        }
        .note {
            font-size: 13px;
            color: #6b7280;
            line-height: 1.4;
            margin-bottom: 24px;
        }
        .footer {
            border-top: 1px solid #f3f4f6;
            padding-top: 16px;
            font-size: 12px;
            color: #9ca3af;
            text-align: center;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="brand">Qolqanat</div>
        <div class="text">
            Здравствуйте! Используйте указанный проверочный код для подтверждения вашего адреса электронной почты:
        </div>
        <div class="code-container">
            <span class="code">{{ code }}</span>
        </div>
        <div class="note">
            Код действителен в течение 10 минут. Если вы не регистрировались на платформе, просто проигнорируйте это письмо.
        </div>
        <div class="footer">
            &copy; 2026 Qolqanat. Все права защищены.
        </div>
    </div>
</body>
</html>"""