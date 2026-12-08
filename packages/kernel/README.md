# packages/kernel

The doors for env, secrets, logs and S3. A leaf: it imports no other package of ours, and every
layer may use it. The S3 and Secrets Manager clients are the only AWS SDK packages an app repo
may use. The CI check reads imports and client construction, not only file names. Other AWS
belongs in NerdApply_Infra_AWS.

**`src/` is shared code.** It is the same in every Nerd Apply repo, kept in nerdapply-shared
`repo-kit/files/packages/kernel/src/`, and the daily sweep keeps this copy identical by pull request.
Never edit it here. Change it in nerdapply-shared, with a test. `package.json` is yours: give the
package your repo's name (the pipeline's is `@pipeline/kernel`).

| File | The door |
|---|---|
| `src/env.ts` | The only reader of `process.env`. `env`, `requireEnv`, `envFlag`, `envNumber`, `envInt`, `envOneOf`. The one region rule: `AWS_REGION`, else us-east-1. Errors name the variable, never a value. |
| `src/secrets.ts` | The only reader of AWS Secrets Manager. Each secret is read once per process and cached. A throttled read is retried. A failed read is not cached. Errors never show a value. `secretString`, `secretJson`, `secretField`, `secretRef` (`"<id>#<field>"`). Tests: `setSecretReader` or `setSecretsClient`. |
| `src/s3.ts` | The only S3 client maker. One client per region. `getObjectText`, `getObjectBytes`, `putObject`, `headObject`, `listObjects`, `signedGetUrl`. Tests: `setS3Client`. |
| `src/log.ts` | The only logger. `logger(scope).info(message, detail)` writes one JSON line. Emails keep only their domain and phone numbers are cut, in the message and the detail. An Error logs its name and message, never its stack. Tests: `setLogWriter`. |
