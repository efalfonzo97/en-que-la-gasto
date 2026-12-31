import { StartProfileForm } from "./forms";

export default function WelcomePage() {
  return (
    <main className="mx-auto max-w-sm space-y-4 px-4 py-10">
      <div>
        <h1 className="text-2xl font-bold">¡Hola!</h1>
        <p className="text-muted">
          Armá tu perfil: tus finanzas personales son solo tuyas. Después podés crear grupos compartidos o sumarte con un código.
        </p>
      </div>
      <StartProfileForm />
    </main>
  );
}
