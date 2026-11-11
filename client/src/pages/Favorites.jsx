import { Link } from "react-router-dom";
import Container from "../components/common/Container";
import PropertyCard from "../components/property/PropertyCard";
import EmptyState from "../components/common/EmptyState";
import { useFavoritesStore } from "../store/useFavoritesStore";
import { useAllProperties, useAllProjects } from "../hooks/useProperties";

export default function Favorites() {
  const ids = useFavoritesStore((s) => s.ids);
  const pool = [...useAllProperties(), ...useAllProjects()];
  const items = ids.map((id) => pool.find((p) => p.id === id)).filter(Boolean);
  return (
    <Container className="py-8">
      <h1 className="text-2xl font-bold">Your Saved Properties</h1>
      <p className="text-sm text-ink-secondary">{items.length} saved across Tamil Nadu</p>
      <div className="mt-6">
        {items.length ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {items.map((p) => <PropertyCard key={p.id} property={p} />)}
          </div>
        ) : <EmptyState title="No favorites yet" description="Save properties from anywhere by tapping the heart." action={<Link to="/buy" className="btn-primary btn-md">Explore</Link>} />}
      </div>
    </Container>
  );
}
