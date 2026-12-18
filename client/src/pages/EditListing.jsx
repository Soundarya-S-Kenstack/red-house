import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Container from "../components/common/Container";
import EmptyState from "../components/common/EmptyState";
import SellRentWizard from "../components/postproperty/SellRentWizard";
import WantedWizard from "../components/postproperty/WantedWizard";
import PgWizard from "../components/postproperty/PgWizard";
import JvWizard from "../components/postproperty/JvWizard";
import ProjectWizard from "../components/postproperty/ProjectWizard";
import ApartmentWizard from "../components/postproperty/ApartmentWizard";
import { api, ApiError } from "../lib/api";
import { useUiStore } from "../store/useUiStore";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

/**
 * /edit-listing/:kind/:slug — full edit of a partner's own property or
 * project. Opens the same wizard the listing was posted with, every field
 * filled in, and saves with PUT (the server checks ownership). Products and
 * services keep their in-page modal on My Listings.
 */
export default function EditListing() {
  const { kind, slug } = useParams();
  const nav = useNavigate();
  const toast = useUiStore((s) => s.showToast);
  const [row, setRow] = useState(null);
  const [error, setError] = useState(null);
  useDocumentTitle(row ? `Edit · ${row.title}` : "Edit listing");

  useEffect(() => {
    const path = kind === "project" ? `/projects/${slug}` : `/properties/${slug}`;
    api.get(path)
      .then(setRow)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Could not load this listing"));
  }, [kind, slug]);

  const back = () => nav("/agent/listings");
  const done = () => {
    toast("Listing updated", "success");
    nav("/agent/listings");
  };

  if (error) {
    return <Container className="py-10"><EmptyState title="Can't edit this listing" description={error} /></Container>;
  }
  if (!row) {
    return <Container className="py-10"><div className="h-40 animate-pulse rounded-2xl bg-slate-100" /></Container>;
  }

  const props = { existing: row, onDone: done, onBack: back };
  let form;
  if (kind === "project") {
    // Tower-based apartments use the apartment form; a project without towers
    // (layouts, and older apartment posts) keeps the project form and its type.
    form = row.towers?.length
      ? <ApartmentWizard {...props} />
      : <ProjectWizard {...props} lockedType={row.type || "Layout"} />;
  } else if (row.listingType === "wanted") {
    form = <WantedWizard {...props} />;
  } else if (row.listingType === "pg") {
    form = <PgWizard {...props} />;
  } else if (row.listingType === "jv") {
    form = <JvWizard {...props} />;
  } else {
    form = <SellRentWizard {...props} mode={row.listingType === "rent" ? "rent" : "sell"} />;
  }

  return (
    <Container className="py-6 sm:py-8">
      <div className="mx-auto mb-4 max-w-4xl sm:mb-6">
        <h1 className="text-2xl font-extrabold text-slate-900 sm:text-3xl">Edit listing</h1>
        <p className="mt-1 text-sm text-slate-500">
          <span className="font-mono">{row.publicId}</span> · {row.title}
        </p>
      </div>
      {form}
    </Container>
  );
}
