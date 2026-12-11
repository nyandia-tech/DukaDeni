# DukaDeni backend

## Database setup

Run migrations from this directory after updating the application:

```powershell
.\credit\Scripts\python.exe manage.py migrate
```

Customer, credit-sale, and M-Pesa payment records are stored in the database and scoped to the signed-in shop. On first sign-in, an existing browser ledger is imported only when the server ledger is empty. If the server already has records, the browser copy is left untouched and is not merged automatically.

Legacy payment receipts prefixed with `DEMO` are imported as unverified, so they do not count as collected repayments. The customer balances are preserved as saved in the browser; review those balances against the shop's records.

## M-Pesa callback configuration

Set the following in the ignored `Shop\.env` file:

```text
MPESA_CALLBACK_URL=https://your-public-domain/api/mpesa/callback/
MPESA_CALLBACK_TOKEN=<a-long-random-secret>
```

Keep the token private. The backend appends it to the callback URL sent with each STK Push request and rejects callbacks that do not include the matching token. The callback URL must be reachable by Safaricom over HTTPS. Configure the remaining `MPESA_*` credentials for the chosen Daraja environment as usual, then restart Django after changing the environment file.

Do not treat an STK Push acceptance as a completed payment. Customer balances change only after a callback matches the saved checkout and merchant request IDs, amount, phone number, receipt, and callback token.
