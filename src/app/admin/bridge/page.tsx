import type { Metadata } from "next";
import { isStepUpFresh } from "@/lib/admin/store";
import { requireStaff } from "@/lib/auth/guards";
import { readBridgeAdmin } from "@/lib/bridge/admin";
import { listFailures } from "@/lib/bridge/intake";
import { safely } from "@/lib/safe";
import { effectiveStatus } from "@/lib/site/server-status";
import { BridgeView } from "@/components/admin/bridge-view";
import { Notice } from "@/components/ui/notice";

export const metadata: Metadata = { title: "Сервер" };
export const dynamic = "force-dynamic";

export default async function BridgePage({
  searchParams,
}: PageProps<"/admin/bridge">) {
  const admin = await requireStaff(["admin"]);
  const [sp, data, failures] = await Promise.all([
    searchParams,
    readBridgeAdmin(),
    safely("event failures", listFailures, []),
  ]);
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Сервер</h1>
      <Notice
        error={sp.error}
        ok={sp.ok}
        okTexts={{
          created: "Сервер добавлен. Теперь выпустите ключ.",
          revoked: "Ключ отозван.",
          paused: "Сервер на паузе.",
          resumed: "Пауза снята.",
          resent: "Список игроков поставлен в очередь.",
          retried: "Команда поставлена в очередь заново.",
          remove: "Команда закрыть вход поставлена в очередь.",
          ignore: "Игрок оставлен в whitelist.",
          replayed: "Готово. В списке остались события, которые сайт не понял.",
        }}
      />
      <BridgeView
        {...data}
        failures={failures}
        servers={data.servers.map((s) => ({ ...s, live: effectiveStatus(s) }))}
        siteUrl={process.env.APP_URL ?? ""}
        confirmed={isStepUpFresh(admin.stepUpUntil)}
      />
    </>
  );
}
