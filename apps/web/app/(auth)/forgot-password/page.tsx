import type { Metadata } from "next";
import { AuthHeading } from "../AuthHeading";
import { ForgotForm } from "./ForgotForm";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <AuthHeading title="Forgot your password?" sub="It happens.">
        Enter the email you signed up with and we’ll send a link to choose a new one.
      </AuthHeading>
      <ForgotForm />
    </>
  );
}
