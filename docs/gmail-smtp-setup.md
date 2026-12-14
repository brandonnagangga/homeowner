# Gmail SMTP Configuration Guide for Supabase Auth

Use this procedure to send 6-digit email verification codes and password recovery emails through Gmail SMTP without a paid email service.

## 1. Prepare the System Gmail Account

1. Create or choose a dedicated Gmail account for the portal (do not use a personal account).
2. Open Google Account Security settings.
3. Turn on **2-Step Verification**.
4. Open **App Passwords** in Google Account Security.
5. Create an App Password named `Homeowner Portal SMTP`.
6. Copy the 16-character App Password. Do not use your regular Gmail password.

## 2. Configure Custom SMTP in Supabase Dashboard

1. Open your Supabase project dashboard.
2. Go to **Project Settings -> Authentication -> SMTP Settings**.
3. Turn on **Enable Custom SMTP**.
4. Enter these settings:
   - **Sender email:** your dedicated system Gmail address
   - **Sender name:** `Homeowner Portal`
   - **Host:** `smtp.gmail.com`
   - **Port number:** `587`
   - **Username:** your dedicated system Gmail address
   - **Password:** the 16-character Google App Password
   - **Minimum interval per user:** `60` seconds
5. Save the SMTP settings.

## 3. Configure the 6-Digit Verification Email Template

1. Go to **Authentication -> Email Templates -> Confirm signup**.
2. Set the subject to: `Your Homeowner Portal verification code`
3. Update the body to display the 6-digit code (`{{ .Token }}`):

```html
<h2>Verify Your Email</h2>
<p>Enter this 6-digit code in the Homeowner Portal to verify your email address:</p>
<p style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #15803D;">{{ .Token }}</p>
<p>If you did not create an account, you can ignore this email.</p>
```

4. Save the template.
5. Go to **Authentication -> URL Configuration** and add your production site URL (`https://homeownerportal.vercel.app`) and redirect URL (`https://homeownerportal.vercel.app/reset-password`).

## 4. Verify Email Delivery

1. Open `/register` on the live site.
2. Register with a test email address.
3. Confirm that the 6-digit code arrives in the inbox.
4. Enter the code on `/verify-email` and confirm that `/homeowner/setup` opens.
5. Test `/forgot-password` and confirm that the password recovery email arrives.

Do not commit SMTP credentials to GitHub or place them in frontend environment variables.
