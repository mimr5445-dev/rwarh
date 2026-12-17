import {
  constitutionVersion,
  loadChapterFiles,
  loadChecks,
  loadLedgerSeed,
  loadParts,
} from "@/lib/docs";

export type MemoryNote = {
  id: number;
  chapterSlug: string;
  body: string;
  createdAt: Date;
};

export type MemoryCheck = {
  key: string;
  label: string;
  detail: string;
  done: boolean;
  sortOrder: number;
};

export type MemoryLedger = {
  id: number;
  kind: string;
  title: string;
  body: string;
  sortOrder: number;
  seedKey: string | null;
  source: string;
};

export type MemoryScript = {
  id: number;
  title: string;
  script: string;
  createdAt: Date;
};

export type MemoryMotionProject = {
  id: number;
  title: string;
  environment: string;
  scenario: string;
  createdAt: Date;
  updatedAt: Date;
};

type MemoryState = {
  version: string;
  parts: { slug: string; sortOrder: number; title: string; subtitle: string }[];
  chapters: {
    slug: string;
    partSlug: string;
    sortOrder: number;
    kicker: string;
    title: string;
    summary: string;
    minutes: number;
    body: string;
  }[];
  checks: MemoryCheck[];
  ledger: MemoryLedger[];
  notes: MemoryNote[];
  scripts: MemoryScript[];
  motionProjects: MemoryMotionProject[];
  nextId: number;
};

const globalForMemory = globalThis as typeof globalThis & {
  __rakanMemoryStore?: MemoryState;
};

export function getMemoryStore(): MemoryState {
  if (!globalForMemory.__rakanMemoryStore) {
    const version = constitutionVersion();
    const parts = loadParts();
    const chapters = loadChapterFiles().map((chapter) => ({
      slug: chapter.slug,
      partSlug: chapter.part,
      sortOrder: chapter.order,
      kicker: chapter.kicker,
      title: chapter.title,
      summary: chapter.summary,
      minutes: chapter.minutes,
      body: chapter.body,
    }));
    const checks = loadChecks().map((item) => ({
      key: item.key,
      label: item.label,
      detail: item.detail,
      done: false,
      sortOrder: item.sortOrder,
    }));
    const ledger = loadLedgerSeed().map((entry, index) => ({
      id: index + 1,
      kind: entry.kind,
      title: entry.title,
      body: entry.body,
      sortOrder: entry.sortOrder,
      seedKey: `seed-${index + 1}`,
      source: "seed",
    }));

    globalForMemory.__rakanMemoryStore = {
      version,
      parts,
      chapters,
      checks,
      ledger,
      notes: [],
      scripts: [],
      motionProjects: [],
      nextId: ledger.length + 1,
    };
  }
  return globalForMemory.__rakanMemoryStore;
}
