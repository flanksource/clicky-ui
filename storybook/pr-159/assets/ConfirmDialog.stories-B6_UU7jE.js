import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,t as i}from"./button-YN3nS_2S.js";import{n as a,t as o}from"./ConfirmDialog-DDLUtMPO.js";import{n as s,t as c}from"./useConfirm-BdaIcgFK.js";var l,u,d,f,p,m,h;function g(){return(g=e((()=>{l=t(),r(),a(),c(),u=n(),d={title:`Overlay/ConfirmDialog`,component:o,args:{open:!0,title:`Run against staging?`,message:`Evaluates the expression once per sample (5 runs).`,warning:`Custom SQL functions may change data or consume a generated value.`,confirmLabel:`Run`,cancelLabel:`Cancel`,variant:`default`,onConfirm:()=>void 0,onCancel:()=>void 0},argTypes:{variant:{control:`inline-radio`,options:[`default`,`destructive`],table:{category:`Layout`,defaultValue:{summary:`default`}}},onConfirm:{control:!1,table:{category:`Events`}},onCancel:{control:!1,table:{category:`Events`}}},parameters:{docs:{description:{component:`A small \`Modal\` asking the user to confirm an action, with an optional warning banner.

**Behavior**
- Escape and the close button cancel.

**Usage**
\`\`\`tsx
const { confirm, dialog } = useConfirm();
if (await confirm({ title: 'Delete?', warning: '…' })) remove();
return <>{dialog}</>;
\`\`\``}}}},f={},p={parameters:{docs:{description:{story:"An async destructive action: while `pending` the confirm button is disabled and busy; when the server refuses, `error` shows as an alert above the footer (the `warning` callout stays for the action's risk). Cancel and Escape remain available."}}},render:()=>{let[e,t]=(0,l.useState)(`idle`);return(0,u.jsx)(o,{open:!0,title:`Delete process group?`,message:`Its processes are detached, not stopped.`,warning:`This cannot be undone.`,confirmLabel:`Delete`,variant:`destructive`,pending:e===`pending`,error:e===`failed`?`409 Conflict: the group is still referenced by a rule.`:void 0,onConfirm:()=>{t(`pending`),setTimeout(()=>t(`failed`),800)},onCancel:()=>t(`idle`)})}},m={parameters:{docs:{description:{story:"`useConfirm` returns a promise-based `confirm` and the dialog to render. The promise resolves true on confirm and false on cancel, Escape or close."}}},render:()=>{let{confirm:e,dialog:t}=s(),[n,r]=(0,l.useState)(0);return(0,u.jsxs)(`div`,{className:`space-y-3`,children:[(0,u.jsx)(i,{onClick:async()=>{await e({title:`Run against staging?`,warning:`Custom SQL functions may change data or consume a generated value.`,confirmLabel:`Run`})&&r(e=>e+1)},children:`Run`}),(0,u.jsxs)(`p`,{className:`text-sm text-muted-foreground`,children:[`Runs: `,n]}),t]})}},h=[`Playground`,`PendingAndError`,`PromiseHook`],f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "An async destructive action: while \`pending\` the confirm button is disabled and busy; when the server refuses, \`error\` shows as an alert above the footer (the \`warning\` callout stays for the action's risk). Cancel and Escape remain available."
      }
    }
  },
  render: () => {
    const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
    return <ConfirmDialog open title="Delete process group?" message="Its processes are detached, not stopped." warning="This cannot be undone." confirmLabel="Delete" variant="destructive" pending={state === "pending"} error={state === "failed" ? "409 Conflict: the group is still referenced by a rule." : undefined} onConfirm={() => {
      setState("pending");
      setTimeout(() => setState("failed"), 800);
    }} onCancel={() => setState("idle")} />;
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "\`useConfirm\` returns a promise-based \`confirm\` and the dialog to render. The promise resolves true on confirm and false on cancel, Escape or close."
      }
    }
  },
  render: () => {
    const {
      confirm,
      dialog
    } = useConfirm();
    const [runs, setRuns] = useState(0);
    return <div className="space-y-3">
        <Button onClick={async () => {
        const confirmed = await confirm({
          title: "Run against staging?",
          warning: "Custom SQL functions may change data or consume a generated value.",
          confirmLabel: "Run"
        });
        if (confirmed) setRuns(count => count + 1);
      }}>
          Run
        </Button>
        <p className="text-sm text-muted-foreground">Runs: {runs}</p>
        {dialog}
      </div>;
  }
}`,...m.parameters?.docs?.source}}}})))()}g();export{p as PendingAndError,f as Playground,m as PromiseHook,h as __namedExportsOrder,d as default};