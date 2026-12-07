import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { NewTripForm } from "@/components/trips/new-trip-form";

export const metadata = { title: "New trip" };

export default function NewTripPage() {
  return (
    <PageContainer size="narrow" className="flex flex-col gap-6">
      <PageHeader
        back={{ href: "/trips", label: "Your trips" }}
        title="Plan a new trip"
        description="Start with the basics. You can add stops, travel modes and friends once it's created."
      />
      <NewTripForm />
    </PageContainer>
  );
}
