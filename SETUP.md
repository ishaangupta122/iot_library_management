# Setup

How to set up the cloud side of SmartLib in the AWS console, then connect the website (Vercel) and run the recorder (EC2).

| Service | Used for |
| --- | --- |
| DynamoDB | Sessions, reservations, seat holds, students, settings, sensor events |
| EC2 | Runs the recorder 24/7 |
| IAM | Permissions for EC2 and Vercel |

> Create everything in one region: **Asia Pacific (Mumbai) ap-south-1** (menu at the top right of the console).

## 1. Protect the account

- **MFA:** account name (top right) > Security credentials > Assign MFA device.
- **Spending alert:** Budgets > Create budget > Zero spend budget > your email.

## 2. DynamoDB

**Tables:** DynamoDB > Tables > Create table. For each, choose **Customize settings > Capacity mode: On-demand** and leave the rest as default.

| Table name | Partition key (String) |
| --- | --- |
| `smartlib-sessions` | `id` |
| `smartlib-reservations` | `id` |
| `smartlib-holds` | `seatId` |
| `smartlib-students` | `id` |
| `smartlib-settings` | `id` |
| `smartlib-events` | `id` |

**Time index:** open the table > Indexes > Create index (projection: All).

| Table | Partition key | Sort key | Index name |
| --- | --- | --- | --- |
| `smartlib-sessions` | `pk` (String) | `startedAt` (String) | `byTime` |
| `smartlib-reservations` | `pk` (String) | `createdAt` (String) | `byTime` |

**Auto-delete (TTL):** for `smartlib-holds` and `smartlib-events`, open the table > Additional settings > Time to Live > Turn on, attribute `ttl`.

## 3. IAM

**Policy:** IAM > Policies > Create policy > JSON. Paste this, replace `ACCOUNT_ID` (12 digits, under your account name) and name it `smartlib-access`.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem",
                 "dynamodb:Query", "dynamodb:Scan", "dynamodb:BatchWriteItem", "dynamodb:ConditionCheckItem"],
      "Resource": ["arn:aws:dynamodb:ap-south-1:ACCOUNT_ID:table/smartlib-*",
                   "arn:aws:dynamodb:ap-south-1:ACCOUNT_ID:table/smartlib-*/index/*"]
    }
  ]
}
```

**Role for EC2:** IAM > Roles > Create role > AWS service > EC2 > attach `smartlib-access` > name `smartlib-ec2`.

**User for Vercel:** IAM > Users > Create user `smartlib-vercel` (no console access) > Attach policies directly > `smartlib-access`. Then Security credentials > Create access key > Application running outside AWS. **Copy both keys now**; the secret is shown only once.

## 4. Website (laptop and Vercel)

Add to `.env.local`:

```
NEXT_PUBLIC_DATA_SOURCE=aws
SMARTLIB_AWS_REGION=ap-south-1
SMARTLIB_AWS_ACCESS_KEY_ID=<from step 3>
SMARTLIB_AWS_SECRET_ACCESS_KEY=<from step 3>
DYNAMODB_TABLE_PREFIX=smartlib-
```

On **Vercel**, add every variable from `.env.local` under Settings > Environment Variables, then redeploy. Add the Vercel domain under Firebase > Authentication > Settings > Authorized domains.

Then in `/admin` > Settings, save the opening hours and upload the student list.

## 5. Recorder (EC2)

Push the code to GitHub first; the server clones it from there.

**Launch:** EC2 > Launch instance.

| Setting | Value |
| --- | --- |
| Name | `smartlib-recorder` |
| Image / type | Amazon Linux 2023 / t3.micro |
| Key pair | Create new: `smartlib-key`, RSA, `.pem` (keep the file) |
| Network | Allow SSH from **My IP** only |
| Advanced > IAM instance profile | `smartlib-ec2` |

**Connect:** instance > Connect > EC2 Instance Connect, or from your terminal:

```bash
chmod 400 ~/Downloads/smartlib-key.pem
ssh -i ~/Downloads/smartlib-key.pem ec2-user@<public-ip>
```

**Install and configure:**

```bash
sudo dnf install -y git
curl -fsSL https://rpm.nodesource.com/setup_24.x | sudo bash -
sudo dnf install -y nodejs
sudo npm install -g pm2

git clone -b <branch> <repository URL> smartlib
cd smartlib && npm ci
nano .env.local
```

Paste your `.env.local` **without** `SMARTLIB_AWS_ACCESS_KEY_ID` and `SMARTLIB_AWS_SECRET_ACCESS_KEY` (the `smartlib-ec2` role replaces them). Save: Ctrl+O, Enter, Ctrl+X.

**Start:**

```bash
pm2 start npm --name recorder -- run recorder
pm2 save
pm2 startup        # run the command it prints (auto-start after reboot)
pm2 logs recorder  # should show "Recording ir1, ir2, ir3"
```

Stop any recorder running on your laptop; only one may run at a time.

**Update:** `cd smartlib && git pull && npm ci && pm2 restart recorder`

**Troubleshooting**

| Problem | Fix |
| --- | --- |
| `UNPROTECTED PRIVATE KEY FILE` | `chmod 400` the `.pem` file |
| `Permission denied (publickey)` | User must be `ec2-user` |
| `Connection timed out` | Security group > Edit inbound rules > SSH from **My IP** again |
| `CredentialsProviderError` in logs | Instance > Actions > Security > Modify IAM role > `smartlib-ec2`, then `pm2 restart recorder` |

## 6. Verify

| Action | Expected |
| --- | --- |
| Sit on a seat | Seat turns occupied; a row appears in `smartlib-sessions` |
| Reserve at the kiosk | Rows appear in `smartlib-reservations` and `smartlib-holds` |
| Upload a student CSV | Rows appear in `smartlib-students` |

**Cost:** all within the free tier (t3.micro for 12 months, DynamoDB on-demand). Terminate the instance when the project ends.
