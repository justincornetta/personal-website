import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

const contentRoot = path.join(process.cwd(), "content");

/** With `video`, the slide plays that clip and `src` is its poster. */
export type GalleryItem = { src: string; caption: string; video?: string; previewPosition?: "top left" | "bottom left" | "center" };

export type AboutMedia = {
  type: "image" | "video";
  src?: string;
  href?: string;
  thumb?: string;
  caption: string;
};

export type AboutContent = {
  headline: string;
  quote: string;
  quoteAuthor: string;
  interests: string[];
  media: AboutMedia[];
  body: string;
};

export type ProjectMeta = {
  title: string;
  slug: string;
  subtitle: string;
  summary: string;
  category: string;
  contentType: "Project" | "Writing";
  role: string;
  date: string;
  published: string;
  skills: string[];
  tools: string[];
  featured: boolean;
  order: number;
  status: "published" | "draft" | "private";
  liveUrl?: string;
  externalUrl?: string;
  video?: string;
  cover?: string;
  /** Optional muted, looping MP4 shown as the case-study cover. Index cards keep using `cover`. */
  coverVideo?: string;
  coverVideoCaption?: string;
  /** Poster for the desktop cover video. Falls back to `cover`. */
  coverPoster?: string;
  /** 4:5 video and poster for phones (max-width: 720px). Both are needed. */
  coverVideoMobile?: string;
  coverPosterMobile?: string;
  coverChart?: "multi-ai-agent-setup" | "ai-investment-research-team";
  gallery: GalleryItem[];
};

export type WritingMeta = {
  title: string;
  slug: string;
  summary: string;
  category: string;
  date: string;
  tags: string[];
  featured: boolean;
  status: "published" | "draft" | "private";
  disclosure?: string;
  cover?: string;
  coverFit?: "contain" | "cover";
  coverPosition?: string;
  series?: string;
  seriesSlug?: string;
  seriesLabel?: string;
  seriesOrder?: number;
  chapter?: number;
  externalUrl?: string;
};

export type ContentEntry<T> = T & { body: string };

function readDirectory(folder: string) {
  const dir = path.join(contentRoot, folder);
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".mdx"))
    .map((file) => path.join(dir, file));
}

function asArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(String);
  }
  if (typeof value === "string" && value.length > 0) {
    return [value];
  }
  return [];
}

function asGallery(value: unknown): GalleryItem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item) => ({
      src: String(item.src ?? ""),
      caption: String(item.caption ?? ""),
      video: item.video ? String(item.video) : undefined,
    }))
    .filter((item) => item.src.length > 0);
}

function readEntry<T>(filePath: string, normalize: (data: matter.GrayMatterFile<string>["data"]) => T) {
  const source = fs.readFileSync(filePath, "utf8");
  const parsed = matter(source);
  return { ...normalize(parsed.data), body: parsed.content };
}

function byOrderThenDate(a: ProjectMeta, b: ProjectMeta) {
  if (a.order !== b.order) {
    return a.order - b.order;
  }
  return new Date(b.date).getTime() - new Date(a.date).getTime();
}

function normalizeProject(data: matter.GrayMatterFile<string>["data"]): ProjectMeta {
  return {
    title: String(data.title ?? ""),
    slug: String(data.slug ?? ""),
    subtitle: String(data.subtitle ?? ""),
    summary: String(data.summary ?? ""),
    category: String(data.category ?? ""),
    contentType: (String(data.contentType ?? "Project") as ProjectMeta["contentType"]),
    role: String(data.role ?? ""),
    date: String(data.date ?? ""),
    published: String(data.published ?? ""),
    skills: asArray(data.skills),
    tools: asArray(data.tools),
    featured: Boolean(data.featured),
    order: Number.isFinite(Number(data.order)) ? Number(data.order) : 99,
    status: String(data.status ?? "draft") as ProjectMeta["status"],
    liveUrl: data.liveUrl ? String(data.liveUrl) : undefined,
    externalUrl: data.externalUrl ? String(data.externalUrl) : undefined,
    video: data.video ? String(data.video) : undefined,
    cover: data.cover ? String(data.cover) : undefined,
    coverVideo: data.coverVideo ? String(data.coverVideo) : undefined,
    coverVideoCaption: data.coverVideoCaption ? String(data.coverVideoCaption) : undefined,
    coverPoster: data.coverPoster ? String(data.coverPoster) : undefined,
    coverVideoMobile: data.coverVideoMobile ? String(data.coverVideoMobile) : undefined,
    coverPosterMobile: data.coverPosterMobile ? String(data.coverPosterMobile) : undefined,
    coverChart:
      data.coverChart === "multi-ai-agent-setup" || data.coverChart === "ai-investment-research-team"
        ? data.coverChart
        : undefined,
    gallery: asGallery(data.gallery),
  };
}

function normalizeWriting(data: matter.GrayMatterFile<string>["data"]): WritingMeta {
  return {
    title: String(data.title ?? ""),
    slug: String(data.slug ?? ""),
    summary: String(data.summary ?? ""),
    category: String(data.category ?? ""),
    date: String(data.date ?? ""),
    tags: asArray(data.tags),
    featured: Boolean(data.featured),
    status: String(data.status ?? "draft") as WritingMeta["status"],
    disclosure: data.disclosure ? String(data.disclosure) : undefined,
    cover: data.cover ? String(data.cover) : undefined,
    coverFit: data.coverFit === "cover" ? "cover" : data.coverFit === "contain" ? "contain" : undefined,
    coverPosition: data.coverPosition ? String(data.coverPosition) : undefined,
    series: data.series ? String(data.series) : undefined,
    seriesSlug: data.seriesSlug ? String(data.seriesSlug) : undefined,
    seriesLabel: data.seriesLabel ? String(data.seriesLabel) : undefined,
    seriesOrder: Number.isFinite(Number(data.seriesOrder)) && Number(data.seriesOrder) > 0 ? Number(data.seriesOrder) : undefined,
    chapter: Number.isFinite(Number(data.chapter)) && Number(data.chapter) > 0 ? Number(data.chapter) : undefined,
    externalUrl: data.externalUrl ? String(data.externalUrl) : undefined,
  };
}

export function getAllProjects(): ContentEntry<ProjectMeta>[] {
  return readDirectory("projects")
    .map((filePath) => readEntry<ProjectMeta>(filePath, normalizeProject))
    .sort(byOrderThenDate);
}

export function getPublishedProjects() {
  return getAllProjects().filter((project) => project.status === "published");
}

export function getFeaturedProjects() {
  // Same visibility rule as the project pages: drafts show on Vercel preview deployments only.
  return getViewableProjects().filter((project) => project.featured);
}

// Draft projects render on Vercel preview deployments only, so a case study can be
// reviewed on its PR preview before it goes live. Production and local builds skip them.
export function getViewableProjects() {
  const showDrafts = process.env.VERCEL_ENV === "preview";
  return getAllProjects().filter(
    (project) => project.status === "published" || (showDrafts && project.status === "draft"),
  );
}

export function getProjectBySlug(slug: string) {
  return getViewableProjects().find((project) => project.slug === slug);
}

export function getAllWriting(): ContentEntry<WritingMeta>[] {
  return readDirectory("writing")
    .map((filePath) => readEntry<WritingMeta>(filePath, normalizeWriting))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export function getPublishedWriting() {
  return getAllWriting().filter((entry) => entry.status === "published");
}

export function getWritingBySlug(slug: string) {
  return getPublishedWriting().find((entry) => entry.slug === slug);
}

export function getAbout(): AboutContent {
  const parsed = matter(fs.readFileSync(path.join(contentRoot, "about.mdx"), "utf8"));
  const data = parsed.data as Record<string, unknown>;
  const rawMedia = Array.isArray(data.media) ? data.media : [];
  const media: AboutMedia[] = rawMedia
    .filter((m): m is Record<string, unknown> => Boolean(m) && typeof m === "object")
    .map((m) => ({
      type: m.type === "video" ? "video" : "image",
      src: m.src ? String(m.src) : undefined,
      href: m.href ? String(m.href) : undefined,
      thumb: m.thumb ? String(m.thumb) : undefined,
      caption: String(m.caption ?? ""),
    }));
  return {
    headline: String(data.headline ?? ""),
    quote: String(data.quote ?? ""),
    quoteAuthor: String(data.quoteAuthor ?? ""),
    interests: asArray(data.interests),
    media,
    body: parsed.content,
  };
}
