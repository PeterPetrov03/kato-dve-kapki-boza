import { Suspense } from "react";
import VoterRegisterForm from "./VoterRegisterForm";

export default function Page() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <VoterRegisterForm />
    </Suspense>
  );
}