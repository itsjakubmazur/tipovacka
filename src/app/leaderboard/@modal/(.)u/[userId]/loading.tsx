import { BrandLoader } from "@/components/brand-loader";
import { Modal } from "@/components/modal";

// Instant feedback while the tipper-detail modal's data loads - the
// backdrop + the moving logo appear immediately on tap, so the app
// never looks unresponsive.
export default function Loading() {
  return (
    <Modal>
      <BrandLoader className="min-h-[40vh]" />
    </Modal>
  );
}
