import { UserRound } from "lucide-react";
import Input from "../common/Input";
import { useAuth } from "../../hooks/useAuth";
import { isMobile } from "../../hooks/useAccountContact";

/**
 * The customer's number on a listing a Super Admin posts for them; buyers'
 * Call and WhatsApp then reach the customer. Optional — left empty, the
 * account's own number is used. Everyone else always posts with their
 * registered number, so this renders nothing for them.
 */
export default function CustomerContactField({ value, onChange }) {
  const { isSuperAdmin } = useAuth();
  if (!isSuperAdmin) return null;
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50/50 p-4">
      <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue-600 sm:flex">
        <UserRound className="h-5 w-5" />
      </span>
      <Input
        label="Customer Contact Number"
        type="tel"
        inputMode="numeric"
        maxLength={10}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 10))}
        placeholder="10-digit mobile"
        error={value && !isMobile(value) ? "Enter a valid 10-digit mobile number" : undefined}
        hint="Buyers will call and WhatsApp this number. Leave empty to use the account's number."
      />
    </div>
  );
}
