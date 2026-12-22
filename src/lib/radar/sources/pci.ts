import "server-only";
import { listPciConcursos, pciEnabled } from "@/lib/pci/client";
import { pciItem } from "../pci-map";
import type { RadarSource } from "../source";

/** PCI Concursos MCP: written and off until the PCI authorizes in writing (PCI_AUTHORIZED=on, decision 0011). */
export const pciSource: RadarSource = {
  id: "pci",
  enabled: pciEnabled,
  async fetch(now) {
    return (await listPciConcursos()).map((concurso) => pciItem(concurso, now));
  },
};
