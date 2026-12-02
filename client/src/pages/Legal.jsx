import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import Container from "../components/common/Container";
import { site } from "../config/site";

/**
 * Terms of Use / Privacy Policy.
 *
 * These previously pointed at /about, which is a marketing page — a compliance
 * exposure as well as a broken link. This is baseline boilerplate covering how
 * the platform actually behaves (accounts, listings, enquiries, local storage);
 * it should be reviewed by counsel before launch.
 */

const LAST_UPDATED = "26 July 2026";

const TERMS = [
  {
    heading: "1. Accepting these terms",
    body: [
      `By accessing ${site.name} you agree to these terms. If you do not agree, please do not use the platform.`,
      "We may update these terms as the service changes. Continued use after an update means you accept the revised terms.",
    ],
  },
  {
    heading: "2. Accounts",
    body: [
      "You need an account to post listings, save properties, or manage enquiries. You are responsible for the accuracy of the details you provide and for keeping your login credentials secure.",
      "We verify mobile numbers by OTP. You must not create an account on someone else's behalf without their permission.",
    ],
  },
  {
    heading: "3. Listings",
    body: [
      "You may only list property, products or services you are authorised to advertise. Listings must be accurate, must not be duplicated, and must not misrepresent price, area, ownership or approval status.",
      "Property and project listings are reviewed by our team before going live. We may reject, edit or remove any listing that breaches these terms, and may suspend accounts that do so repeatedly.",
    ],
  },
  {
    heading: "4. Enquiries and contact details",
    body: [
      "When you submit an enquiry, your name and phone number are shared with the owner or agent of that listing so they can respond. Do not use contact details obtained through the platform for bulk marketing.",
      `${site.name} is a listings platform. We are not a party to any transaction, do not act as an agent for either side, and do not guarantee the accuracy of listings posted by users.`,
    ],
  },
  {
    heading: "5. Prohibited use",
    body: [
      "Do not scrape the platform, attempt to bypass access controls, upload malicious files, or post unlawful, misleading or offensive content.",
    ],
  },
  {
    heading: "6. Liability",
    body: [
      "The platform is provided on an \"as is\" basis. To the extent permitted by law, we are not liable for losses arising from your reliance on any listing or from dealings with other users. Always verify documents and approvals independently before making a payment.",
    ],
  },
  {
    heading: "7. Contact",
    body: [
      `Questions about these terms: call or WhatsApp ${site.phone}.`,
    ],
  },
];

const PRIVACY = [
  {
    heading: "1. What we collect",
    body: [
      "Account details you give us: name, email, phone number and — if you register as an agent — your agency and professional details.",
      "Listing content you upload, including images and location details.",
      "Enquiries you send, including the message and the contact details attached to it.",
      "Basic technical data such as your IP address, kept in server logs for security and abuse prevention.",
    ],
  },
  {
    heading: "2. How we use it",
    body: [
      "To operate your account, publish your listings, and route your enquiries to the right owner or agent.",
      "To verify your mobile number by OTP and to keep the platform secure.",
      "To review listings before they go live and to investigate reports of misuse.",
    ],
  },
  {
    heading: "3. What we share",
    body: [
      "When you submit an enquiry, the listing owner receives your name, phone number and message — that is the purpose of the enquiry.",
      "We do not sell your personal data. We share it with service providers only where needed to run the platform, and with authorities where the law requires it.",
    ],
  },
  {
    heading: "4. Stored on your device",
    body: [
      "We keep your session token and preferences in your browser's local storage so you stay signed in. Saved properties and comparisons are also stored locally on your device.",
      "Clearing your browser storage signs you out and clears those local preferences.",
    ],
  },
  {
    heading: "5. Retention and your choices",
    body: [
      "We keep account and listing data for as long as your account is active. You can edit or delete your listings at any time from your dashboard, and update your profile details from your account page.",
      `To request access to, correction of, or deletion of your personal data, call or WhatsApp ${site.phone}.`,
    ],
  },
  {
    heading: "6. Contact",
    body: [
      `Questions about privacy: call or WhatsApp ${site.phone}.`,
    ],
  },
];

export default function Legal({ kind = "terms" }) {
  const isTerms = kind === "terms";
  const title = isTerms ? "Terms of Use" : "Privacy Policy";
  const sections = isTerms ? TERMS : PRIVACY;

  return (
    <Container className="py-8">
      <nav className="flex flex-wrap items-center gap-1 text-sm text-ink-secondary">
        <Link to="/" className="hover:text-brand">Home</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="text-ink">{title}</span>
      </nav>

      <div className="mt-4 max-w-3xl">
        <h1 className="text-2xl font-bold text-ink">{title}</h1>
        <p className="mt-1 text-sm text-ink-secondary">Last updated {LAST_UPDATED}</p>

        <div className="mt-8 space-y-7">
          {sections.map((s) => (
            <section key={s.heading}>
              <h2 className="text-base font-semibold text-ink">{s.heading}</h2>
              {s.body.map((p, i) => (
                <p key={i} className="mt-2 text-sm leading-relaxed text-ink-secondary">{p}</p>
              ))}
            </section>
          ))}
        </div>

        <div className="mt-10 rounded-xl border border-line bg-surface-muted p-5 text-sm text-ink-secondary">
          {isTerms ? (
            <>Also see our <Link to="/privacy" className="font-medium text-brand hover:underline">Privacy Policy</Link>.</>
          ) : (
            <>Also see our <Link to="/terms" className="font-medium text-brand hover:underline">Terms of Use</Link>.</>
          )}
        </div>
      </div>
    </Container>
  );
}
