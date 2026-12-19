interface SponsorRequiredCardProps {
  onGoToGenerate?: () => void;
}

export function SponsorRequiredCard({ onGoToGenerate }: SponsorRequiredCardProps) {
  return (
    <div className="rounded-[20px] border border-ink/10 bg-white shadow-[0_30px_60px_-40px_rgba(0,0,0,0.25)]">
      <div className="p-6 text-center sm:p-8">
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-pastel-blue/60 sm:mb-4 sm:h-12 sm:w-12">
          <span className="text-lg font-semibold text-ink sm:text-xl" aria-hidden="true">
            !
          </span>
        </div>
        <h3 className="mb-2 text-sm font-semibold text-ink sm:text-base">
          Sponsor Wallet Required
        </h3>
        <p className="mx-auto max-w-sm text-xs leading-relaxed text-ink/70 sm:text-sm">
          Generate a sponsor wallet first on the Generate tab and fund it with gas fees.
        </p>
        {onGoToGenerate && (
          <button
            type="button"
            onClick={onGoToGenerate}
            className="mt-5 inline-flex h-10 items-center justify-center rounded-lg bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-ink/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
          >
            Go to Generate
          </button>
        )}
      </div>
    </div>
  );
}
