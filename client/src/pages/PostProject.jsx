import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import Container from "../components/common/Container";
import Button from "../components/common/Button";
import ProjectWizard from "../components/postproperty/ProjectWizard";
import ProjectTypeFlow from "../components/postproperty/ProjectTypeFlow";
import ExpiryNotice from "../components/postproperty/ExpiryNotice";
import { useScrollToTop } from "../hooks/useScrollToTop";

export default function PostProject() {
  const nav = useNavigate();
  // /post-project?type=apartment (and the old /post-apartment link) opens with
  // Apartment already picked.
  const [qs] = useSearchParams();
  // Previously this redirected straight to /projects on success, which left no
  // room to show the listing's expiry date. Publishing now lands on a short
  // confirmation instead.
  const [created, setCreated] = useState(null);

  // Publishing swaps the wizard for the confirmation card, from a button at
  // the bottom of the last step.
  useScrollToTop(Boolean(created));

  return (
    <Container className="py-8">
      {created ? (
        <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-xl">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 shadow-inner">
            <CheckCircle2 className="h-10 w-10" strokeWidth={2.5} />
          </div>
          <h3 className="mt-6 text-2xl font-extrabold text-slate-900 sm:text-3xl">Project published!</h3>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Your project is live and visible to buyers across Tamil Nadu.
          </p>

          <ExpiryNotice expiresAt={created?.expiresAt} className="mt-6 text-left" />

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Button onClick={() => setCreated(null)} leftIcon={<ArrowLeft className="h-4 w-4" />} variant="outline">
              Post another
            </Button>
            <Link to="/projects" className="btn-primary btn-md">View all projects →</Link>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-6">
            <h1 className="text-3xl font-extrabold text-slate-900">Post a New Project</h1>
            <p className="mt-1 text-sm text-slate-500">
              Pick Layout or Apartment, then fill in the project details.
            </p>
          </div>
          <ProjectTypeFlow
            initialType={qs.get("type")}
            onDone={(project) => setCreated(project || {})}
            onBack={() => nav("/")}
            renderLayout={(p) => <ProjectWizard {...p} lockedType="Layout" />}
          />
        </>
      )}
    </Container>
  );
}
