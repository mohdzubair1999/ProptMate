import { setCurrency } from "@/lib/actions/priceList";
import { CURRENCIES } from "@/lib/currency";

export default function CurrencyPicker({ value }: { value: string }) {
  return (
    <form action={setCurrency} className="mt-4 flex items-center gap-2 text-sm" data-testid="currency-picker">
      <label htmlFor="cur" className="text-slate">Currency</label>
      <select id="cur" name="currency" defaultValue={value} className="border border-line rounded-lg px-2 py-1">{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</select>
      <button className="text-signal hover:underline">Save</button>
    </form>
  );
}
