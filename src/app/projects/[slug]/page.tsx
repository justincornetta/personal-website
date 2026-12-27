import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MDXRemote } from "next-mdx-remote/rsc";
import { CaseVideo } from "@/components/case-video";
import { GalleryCarousel } from "@/components/gallery-carousel";
import { mdxComponents } from "@/components/mdx-components";
import { MultiAgentSetup } from "@/components/multi-agent-setup";
import { InvestmentResearchTeam } from "@/components/investment-research-team";
import { getProjectBySlug, getViewableProjects } from "@/lib/content";

type ProjectPageProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return getViewableProjects().map((project) => ({ slug: project.slug }));
}

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  const { slug } = await params;
  const project = getProjectBySlug(slug);
  if (!project) {
    return {};
  }
  return {
    title: project.title,
    description: project.summary,
  };
}

function youtubeEmbed(url?: string) {
  if (!url) return null;
  const match = url.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{6,})/);
  return match?.[1] ? `https://www.youtube-nocookie.com/embed/${match[1]}` : null;
}

export default async function ProjectPage({ params }: ProjectPageProps) {
  const { slug } = await params;
  const project = getProjectBySlug(slug);
  if (!project) {
    notFound();
  }

  const embed = youtubeEmbed(project.video);
  const published =
    project.published ||
    (project.date
      ? new Date(project.date).toLocaleDateString("en-US", { month: "short", year: "numeric" })
      : "");

  return (
    <article className="page-shell case" style={{ paddingBottom: "clamp(3rem, 8vw, 6rem)" }}>
      <Link href="/projects" className="case__back">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 18l-6-6 6-6" />
        </svg>
        Back to Projects
      </Link>

      <h1 className="case__title">{project.title}</h1>
      {project.subtitle ? <p className="case__sub">{project.subtitle}</p> : null}

      <dl className="case__meta">
        {published ? (
          <div>
            <dt>Published</dt>
            <dd>{published}</dd>
          </div>
        ) : null}
        {project.role ? (
          <div>
            <dt>Role</dt>
            <dd>{project.role}</dd>
          </div>
        ) : null}
        {project.skills.length ? (
          <div>
            <dt>Skills</dt>
            <dd>
              <div className="interests" style={{ marginTop: "0.15rem" }}>
                {project.skills.map((skill) => (
                  <span className="chip" key={skill}>
                    {skill}
                  </span>
                ))}
              </div>
            </dd>
          </div>
        ) : null}
        {project.tools.length ? (
          <div>
            <dt>Tools</dt>
            <dd>
              <div className="interests" style={{ marginTop: "0.15rem" }}>
                {project.tools.map((tool) => (
                  <span className="chip" key={tool}>
                    {tool}
                  </span>
                ))}
              </div>
            </dd>
          </div>
        ) : null}
      </dl>

      {!embed && project.coverChart === "multi-ai-agent-setup" ? (
        // The live chart from the Projects page, in a box the size of a normal cover. It scrolls inside.
        <div className="case__cover case__cover--chart" tabIndex={0} role="region" aria-label="My Multi-AI Agent Setup chart. Scroll inside to see all of it.">
          <MultiAgentSetup />
        </div>
      ) : !embed && project.coverChart === "ai-investment-research-team" ? (
        // The interactive workflow diagram, in a box the size of a normal cover. It scrolls inside.
        <div className="case__cover case__cover--chart case__cover--fit" role="region" aria-label="Building My AI Investment Research Team workflow.">
          <InvestmentResearchTeam />
        </div>
      ) : !embed && project.coverVideo ? (
        <CaseVideo
          className="case__cover case__cover--video"
          src={project.coverVideo}
          poster={project.coverPoster ?? project.cover}
          srcMobile={project.coverVideoMobile}
          posterMobile={project.coverPosterMobile}
          caption={project.coverVideoCaption}
          label={`Cover video for ${project.title}, looping. ${project.summary}`}
        />
      ) : !embed && project.cover ? (
        <figure className="case__cover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={project.cover} alt={`${project.title} project interface`} />
        </figure>
      ) : null}

      {embed ? (
        <div className="video" style={{ marginTop: "2rem" }}>
          <iframe
            src={embed}
            title={`${project.title} walkthrough`}
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            loading="lazy"
          />
        </div>
      ) : null}

      <div className="case__body prose-content">
        <MDXRemote source={project.body} components={mdxComponents} />
      </div>

      <GalleryCarousel items={project.gallery} />
    </article>
  );
}
