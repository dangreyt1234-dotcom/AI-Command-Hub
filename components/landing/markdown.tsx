import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

export function Markdown({ children }: { children: string }) {
  return (
    <div className="text-[15px] leading-relaxed text-slate-300">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: p => <h3 className="mb-3 mt-5 font-display text-xl font-bold text-white first:mt-0" {...p} />,
          h2: p => <h4 className="mb-2 mt-5 font-display text-lg font-semibold text-white first:mt-0" {...p} />,
          h3: p => <h5 className="mb-2 mt-4 font-semibold text-white first:mt-0" {...p} />,
          h4: p => <h6 className="mb-2 mt-4 font-semibold text-white" {...p} />,
          p: p => <p className="my-3" {...p} />,
          ul: p => <ul className="my-3 list-disc space-y-1.5 pl-5" {...p} />,
          ol: p => <ol className="my-3 list-decimal space-y-1.5 pl-5" {...p} />,
          strong: p => <strong className="font-semibold text-white" {...p} />,
          a: p => <a className="text-blue-300 underline" target="_blank" rel="noreferrer" {...p} />,
          hr: () => <hr className="my-5 border-white/10" />,
          table: p => <div className="my-4 overflow-x-auto rounded-xl ring-1 ring-white/10"><table className="w-full min-w-[520px] text-sm" {...p} /></div>,
          th: p => <th className="bg-white/5 px-3 py-2 text-left font-semibold text-white" {...p} />,
          td: p => <td className="border-t border-white/5 px-3 py-2" {...p} />,
          input: p => <input {...p} disabled className="mr-2 accent-blue-500" />,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
