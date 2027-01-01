// What a morning setup answer says, line by line. Shown with one the server turned down
// (or held behind one), so nothing the tech entered is lost and it can be entered again.
import type { SetupRequest } from "@/lib/db/outbox";
import { describeRemoval } from "@/lib/checklists/removal-methods";
import { ITEM_LABEL } from "@/lib/checklists/pre-work";
import { BRIEFING_GROUPS, describeGroup, GROUP_LABEL } from "./briefing";

/** `nameOf`: a list row's material, where the screen has the list. */
export function setupDetails(r: SetupRequest, nameOf: (materialId: string) => string | undefined = () => undefined): string[] {
  const later = r.enteredLater ? [`Entered later: ${r.enteredLater.reason}`] : [];
  switch (r.type) {
    case "save-briefing":
      return [
        ...BRIEFING_GROUPS.filter((g) => g !== "negativeAir" || r.answers.containment !== "none").map((g) => `${GROUP_LABEL[g]}: ${describeGroup(r.answers, g)}`),
        ...later,
      ];
    case "save-scope":
      return [
        ...(r.noRemoval ? ["No removal today (prep / setup only)"] : []),
        ...r.items.map((i) => {
          const added = r.newMaterials.find((m) => m.id === i.materialId);
          const name = added
            ? `${added.material} · ${added.location}${added.quantity && added.unit ? ` · ${added.quantity} ${added.unit}` : ""}${added.asbestosContent ? ` · ${added.asbestosContent}` : ""} (${added.source})`
            : i.materialId === null
              ? `${i.typedMaterial} · ${i.typedLocation}`
              : (nameOf(i.materialId) ?? "A material from the list");
          return `${name}: ${describeRemoval(i.removalMethod, i.removalOther)}`;
        }),
        ...later,
      ];
    case "save-scope-change":
      return [
        `${r.material} · ${r.location}${r.quantity && r.unit ? ` · ${r.quantity} ${r.unit}` : ""}`,
        `Approved by ${r.approvedBy}, ${r.basis}`,
        ...(r.basisNote ? [r.basisNote] : []),
        ...later,
      ];
    case "save-inspection":
      return [
        `Crew ${r.crew.licensed ? "licensed" : "not licensed"}, ${r.crew.workers} workers`,
        "typed" in r.manometer ? `Manometer ${r.manometer.typed}` : "No manometer reading",
        ...r.items.map((i) => `${ITEM_LABEL[i.item]}: ${i.result === "ok" ? "OK" : "problem"}${i.note ? `, ${i.note}` : ""}`),
        ...(r.notAuthorizedReason?.trim() ? [`Work not authorized: ${r.notAuthorizedReason.trim()}`] : []),
        ...later,
      ];
    case "save-recheck":
      return [`Cause: ${r.cause}`, `Fixed: ${r.fix}`, ...(r.typed === null ? [] : [`Manometer ${r.typed}`]), ...later];
  }
}
