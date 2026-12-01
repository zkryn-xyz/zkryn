import Link from "next/link";

export default function NotFound() {
  return (
    <section className="wrap py-32 text-center">
      <p className="tag">404</p>
      <h1 className="h2 mt-4">No page at this address.</h1>
      <Link href="/prove" className="btn btn-white mt-8">
        Make a proof instead
      </Link>
    </section>
  );
}
