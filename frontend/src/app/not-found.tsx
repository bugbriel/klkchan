import Link from "next/link";

export default function NotFound() {
  return (
    <div className="panel text-center">
      <h1 className="text-2xl font-extrabold">Esa página no existe</h1>
      <p className="mt-2 text-muted">Puede que el enlace esté mal escrito o que la página ya no esté.</p>
      <Link href="/" className="btn btn-red mt-4 inline-block">Volver al inicio</Link>
    </div>
  );
}
