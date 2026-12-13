import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,t as i}from"./button-CiPeo4Og.js";import{r as a,t as o}from"./MdxEditorField-BjArdc9C.js";function s(){return(0,l.jsxs)(`span`,{className:`ml-auto self-center px-2 text-xs text-muted-foreground`,children:[`Org: `,(0,c.useContext)(g)]})}var c,l,u,d,f,p,m,h,g,_,v;function y(){return(y=e((()=>{c=t(),r(),a(),l=n(),u={title:`Components/MdxEditorField`,component:o,tags:[`autodocs`],parameters:{docs:{description:{component:"Markdown editor backed by MDXEditor, loaded on demand. A `ref` exposes `getMarkdown`, `setMarkdown`, `focus` and `insertMarkdown`; `fullHeight` fills a sized container and scrolls inside it; a parse failure shows the line, column and a source snippet and is reported through `onError`; `wrapEditor` mounts the editor inside host context providers so plugin UI can read them. If the editor chunk fails to load the field says so and keeps a source textarea."}}},argTypes:{onChange:{control:!1},onError:{control:!1},wrapEditor:{control:!1},plugins:{control:!1},jsxComponents:{control:!1}}},d=`# Quarterly close

1. Reconcile the bank feed.
2. Review accruals.
`,f={render:e=>{let[t,n]=(0,c.useState)(d);return(0,l.jsx)(`div`,{className:`max-w-2xl`,children:(0,l.jsx)(o,{...e,value:t,onChange:n})})}},p={parameters:{docs:{description:{story:"The buttons drive the document through the `ref` without owning its text."}}},render:()=>{let e=(0,c.useRef)(null),[t,n]=(0,c.useState)(d);return(0,l.jsxs)(`div`,{className:`max-w-2xl space-y-3`,children:[(0,l.jsxs)(`div`,{className:`flex gap-2`,children:[(0,l.jsx)(i,{size:`sm`,variant:`outline`,onClick:()=>e.current?.insertMarkdown(`**Reviewed by finance.** `),children:`Insert note`}),(0,l.jsx)(i,{size:`sm`,variant:`outline`,onClick:()=>e.current?.setMarkdown(`# Cleared
`),children:`Replace`}),(0,l.jsx)(i,{size:`sm`,variant:`outline`,onClick:()=>e.current?.focus(),children:`Focus`})]}),(0,l.jsx)(o,{ref:e,value:t,onChange:n})]})}},m={parameters:{layout:`fullscreen`,docs:{description:{story:`In a container with a height the editor fills it, the toolbar stays put and the document scrolls inside.`}}},render:()=>{let[e,t]=(0,c.useState)(Array.from({length:40},(e,t)=>`Paragraph ${t+1} of the document.`).join(`

`));return(0,l.jsx)(`div`,{className:`h-[28rem] p-4`,children:(0,l.jsx)(o,{fullHeight:!0,value:e,onChange:t})})}},h={parameters:{docs:{description:{story:`A malformed JSX tag on line 3. The alert names the line and column and draws the source around it; the textarea keeps the text so it can be corrected, and Retry reloads the rich editor.`}}},render:()=>{let[e,t]=(0,c.useState)(`# Plan

<Journal date=>

Body text
`),[n,r]=(0,c.useState)(null);return(0,l.jsxs)(`div`,{className:`max-w-2xl space-y-3`,children:[(0,l.jsx)(o,{mdxSyntax:!0,value:e,onChange:t,onError:r}),(0,l.jsxs)(`pre`,{className:`rounded-md bg-muted p-density-3 text-xs`,children:[`onError: `,n?JSON.stringify({kind:n.kind,...n.kind===`parse`?{line:n.line,column:n.column}:{}}):`not called`]})]})}},g=(0,c.createContext)(`no organisation`),_={parameters:{docs:{description:{story:"`wrapEditor` puts the editor under the host's provider, so a toolbar extra (or a JSX block editor) reads it."}}},render:()=>{let[e,t]=(0,c.useState)(d);return(0,l.jsx)(`div`,{className:`max-w-2xl`,children:(0,l.jsx)(o,{value:e,onChange:t,toolbar:{extra:(0,l.jsx)(s,{})},wrapEditor:e=>(0,l.jsx)(g.Provider,{value:`Acme Holdings`,children:e})})})}},v=[`Default`,`ImperativeHandle`,`FullHeight`,`LineAwareError`,`WithHostContext`],f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  render: args => {
    const [value, setValue] = useState(PLAN);
    return <div className="max-w-2xl">
        <MdxEditorField {...args} value={value} onChange={setValue} />
      </div>;
  }
}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "The buttons drive the document through the \`ref\` without owning its text."
      }
    }
  },
  render: () => {
    const handle = useRef<MdxEditorHandle>(null);
    const [value, setValue] = useState(PLAN);
    return <div className="max-w-2xl space-y-3">
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => handle.current?.insertMarkdown("**Reviewed by finance.** ")}>
            Insert note
          </Button>
          <Button size="sm" variant="outline" onClick={() => handle.current?.setMarkdown("# Cleared\\n")}>
            Replace
          </Button>
          <Button size="sm" variant="outline" onClick={() => handle.current?.focus()}>
            Focus
          </Button>
        </div>
        <MdxEditorField ref={handle} value={value} onChange={setValue} />
      </div>;
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        story: "In a container with a height the editor fills it, the toolbar stays put and the document scrolls inside."
      }
    }
  },
  render: () => {
    const [value, setValue] = useState(Array.from({
      length: 40
    }, (_, index) => \`Paragraph \${index + 1} of the document.\`).join("\\n\\n"));
    return <div className="h-[28rem] p-4">
        <MdxEditorField fullHeight value={value} onChange={setValue} />
      </div>;
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "A malformed JSX tag on line 3. The alert names the line and column and draws the source around it; the textarea keeps the text so it can be corrected, and Retry reloads the rich editor."
      }
    }
  },
  render: () => {
    const [value, setValue] = useState("# Plan\\n\\n<Journal date=>\\n\\nBody text\\n");
    const [reported, setReported] = useState<MdxEditorFieldError | null>(null);
    return <div className="max-w-2xl space-y-3">
        <MdxEditorField mdxSyntax value={value} onChange={setValue} onError={setReported} />
        <pre className="rounded-md bg-muted p-density-3 text-xs">onError: {reported ? JSON.stringify({
          kind: reported.kind,
          ...(reported.kind === "parse" ? {
            line: reported.line,
            column: reported.column
          } : {})
        }) : "not called"}</pre>
      </div>;
  }
}`,...h.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "\`wrapEditor\` puts the editor under the host's provider, so a toolbar extra (or a JSX block editor) reads it."
      }
    }
  },
  render: () => {
    const [value, setValue] = useState(PLAN);
    return <div className="max-w-2xl">
        <MdxEditorField value={value} onChange={setValue} toolbar={{
        extra: <OrgBadge />
      }} wrapEditor={editor => <OrgContext.Provider value="Acme Holdings">{editor}</OrgContext.Provider>} />
      </div>;
  }
}`,..._.parameters?.docs?.source}}}})))()}y();export{f as Default,m as FullHeight,p as ImperativeHandle,h as LineAwareError,_ as WithHostContext,v as __namedExportsOrder,u as default};