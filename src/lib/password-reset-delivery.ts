export type PasswordResetMessage = { email: string; url: string };
export type PasswordResetSender = (message: PasswordResetMessage) => Promise<void>;

let configuredSender: PasswordResetSender | undefined;

export function configurePasswordResetSender(sender?: PasswordResetSender) {
  configuredSender = sender;
}

export async function sendPasswordReset(message: PasswordResetMessage) {
  if (!configuredSender) {
    throw new Error("Furnizorul de e-mail pentru resetarea parolei nu este configurat.");
  }
  await configuredSender(message);
}
