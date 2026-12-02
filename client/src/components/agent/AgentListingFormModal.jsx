import { useState } from "react";
import Modal from "../common/Modal";
import IntentChooser from "../postproperty/IntentChooser";
import SellRentWizard from "../postproperty/SellRentWizard";
import WantedWizard from "../postproperty/WantedWizard";
import ProjectWizard from "../postproperty/ProjectWizard";
import ProjectTypeFlow from "../postproperty/ProjectTypeFlow";

/**
 * Modal wrapper so agents post properties/projects the same way super admin
 * does — a dialog over the listings table, not a full page. Reuses the
 * public-facing wizards as-is (they already carry the agent-appropriate
 * contact/publish steps); only the container changes.
 */
export default function AgentListingFormModal({ open, kind, onClose, onDone }) {
  const [intent, setIntent] = useState(null);

  const close = () => {
    setIntent(null);
    onClose?.();
  };

  const finish = (created) => {
    setIntent(null);
    onDone?.(created);
  };

  if (kind === "project") {
    return (
      <Modal open={open} onClose={close} title="New Project" size="xl">
        <ProjectTypeFlow onDone={finish} onBack={close} renderLayout={(p) => <ProjectWizard {...p} lockedType="Layout" />} />
      </Modal>
    );
  }

  const title = intent === null ? "New Property — choose listing type" : "New Property";

  return (
    <Modal open={open} onClose={close} title={title} size="xl">
      {intent === null ? (
        <IntentChooser onSelect={setIntent} />
      ) : intent === "wanted" ? (
        <WantedWizard onDone={finish} onBack={() => setIntent(null)} />
      ) : (
        <SellRentWizard mode={intent} onDone={finish} onBack={() => setIntent(null)} />
      )}
    </Modal>
  );
}
