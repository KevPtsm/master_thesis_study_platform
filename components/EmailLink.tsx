export function EmailLink({ address }: { address: string }) {
  return (
    <a href={`mailto:${address}`} className="font-medium text-slate-900 underline">
      {address}
    </a>
  );
}
