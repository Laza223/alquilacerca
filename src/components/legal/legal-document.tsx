import Link from "next/link";
import { Fragment } from "react";
import { parseMarkdown, type Block, type Inline } from "@/lib/simple-markdown";

const linkClass = "text-primary underline underline-offset-4";

function InlineNodes({ nodes }: { nodes: Inline[] }) {
  return nodes.map((node, index) => {
    switch (node.type) {
      case "text":
        return <Fragment key={index}>{node.value}</Fragment>;
      case "code":
        return (
          <code key={index} className="rounded bg-surface px-1">
            {node.value}
          </code>
        );
      case "strong":
        return (
          <strong key={index} className="font-semibold">
            <InlineNodes nodes={node.children} />
          </strong>
        );
      case "link":
        return node.href.startsWith("/") || node.href.startsWith("#") ? (
          <Link key={index} href={node.href} className={linkClass}>
            <InlineNodes nodes={node.children} />
          </Link>
        ) : (
          <a
            key={index}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            <InlineNodes nodes={node.children} />
          </a>
        );
    }
  });
}

function BlockNode({ block }: { block: Block }) {
  switch (block.type) {
    case "heading": {
      const Tag = block.level === 2 ? "h2" : "h3";
      return (
        <Tag
          id={block.id}
          className={`scroll-mt-20 text-text ${block.level === 2 ? "mt-4 type-h2" : "mt-2 type-h3"}`}
        >
          <InlineNodes nodes={block.text} />
        </Tag>
      );
    }
    case "paragraph":
      return (
        <p className="type-body text-text">
          <InlineNodes nodes={block.text} />
        </p>
      );
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return (
        <Tag
          className={`flex flex-col gap-2 pl-5 type-body text-text ${block.ordered ? "list-decimal" : "list-disc"}`}
        >
          {block.items.map((item, index) => (
            <li key={index}>
              <InlineNodes nodes={item} />
            </li>
          ))}
        </Tag>
      );
    }
    case "table":
      return (
        <div
          className="overflow-x-auto rounded-lg border border-border"
          tabIndex={0}
          role="region"
          aria-label="Tabla"
        >
          <table className="w-full min-w-md border-collapse text-left type-small text-text">
            <thead className="bg-surface">
              <tr>
                {block.head.map((cell, index) => (
                  <th key={index} scope="col" className="border-b border-border p-3 font-semibold">
                    <InlineNodes nodes={cell} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-b border-border last:border-0">
                  {row.map((cell, index) => (
                    <td key={index} className="p-3 align-top">
                      <InlineNodes nodes={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "quote":
      return (
        <blockquote className="flex flex-col gap-3 rounded-lg border-l-4 border-primary bg-surface p-4">
          {block.blocks.map((child, index) => (
            <BlockNode key={index} block={child} />
          ))}
        </blockquote>
      );
  }
}

/** Una página de texto largo (términos, privacidad, ayuda). */
export function LegalDocument({
  title,
  subtitle,
  markdown,
}: {
  title: string;
  subtitle?: string;
  markdown: string;
}) {
  return (
    <article className="mx-auto flex w-full max-w-form flex-col gap-4 px-4 pt-8 pb-12 break-words">
      <header className="flex flex-col gap-2">
        <h1 className="type-h1 text-text">{title}</h1>
        {subtitle ? <p className="type-small text-text-muted">{subtitle}</p> : null}
      </header>
      {parseMarkdown(markdown).map((block, index) => (
        <BlockNode key={index} block={block} />
      ))}
    </article>
  );
}
