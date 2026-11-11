import { Link } from "react-router-dom";
import { Home } from "lucide-react";
import Container from "../components/common/Container";

export default function NotFound() {
  return (
    <Container className="py-24 text-center">
      <div className="text-8xl font-black text-brand-accent">404</div>
      <h1 className="mt-4 text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-ink-secondary">The property you're looking for may have moved or sold.</p>
      <Link to="/" className="btn-primary btn-md mt-6 inline-flex"><Home className="w-4 h-4" /> Back Home</Link>
    </Container>
  );
}
