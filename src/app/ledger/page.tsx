import { LedgerSection } from "@/components/ledger-form";
import { Shell } from "@/components/shell";
import { getRoom } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function LedgerPage() {
  const room = await getRoom();
  return (
    <Shell version={room.version} chapters={room.chapters}>
      <p className="eyebrow">السجل المقدس في صورة مصغرة</p>
      <h1>كل فعل يترك أثراً، ولو كان إنشاء هذه الغرفة</h1>
      <p className="lede">
        ما بذرته إعادة الصياغة يبقى. ما تكتبه أنت يبقى. النسخة التالية من النص لا تمسح بصمتك،
        لأنها ليست من مصدر البذرة.
      </p>
      <LedgerSection initialEntries={room.ledger} />
    </Shell>
  );
}
