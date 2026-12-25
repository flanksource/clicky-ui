import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,t as i}from"./button-B7EKC2cO.js";import{n as a,t as o}from"./ConfirmDialog-CmrpoeNi.js";import{n as s,t as c}from"./useConfirm-Dpx4D23I.js";var l,u,d,f,p,m,h,g,_;function v(){return(v=e((()=>{l=t(),r(),a(),c(),u=n(),d={title:`Overlay/ConfirmDialog`,component:o,args:{open:!0,title:`Run against staging?`,message:`Evaluates the expression once per sample (5 runs).`,warning:`Custom SQL functions may change data or consume a generated value.`,confirmLabel:`Run`,cancelLabel:`Cancel`,variant:`default`,onConfirm:()=>void 0,onCancel:()=>void 0},argTypes:{variant:{control:`inline-radio`,options:[`default`,`destructive`],table:{category:`Layout`,defaultValue:{summary:`default`}}},onConfirm:{control:!1,table:{category:`Events`}},onCancel:{control:!1,table:{category:`Events`}}},parameters:{docs:{description:{component:`A small \`Modal\` asking the user to confirm an action, with an optional warning banner.

**Behavior**
- Escape and the close button cancel.

**Usage**
\`\`\`tsx
const { confirm, dialog } = useConfirm();
if (await confirm({ title: 'Delete?', warning: '…' })) remove();
return <>{dialog}</>;
\`\`\``}}}},f={},p={parameters:{docs:{description:{story:"An async destructive action: while `pending` the confirm button is disabled and busy; when the server refuses, `error` shows as an alert above the footer (the `warning` callout stays for the action's risk). Cancel and Escape remain available."}}},render:()=>{let[e,t]=(0,l.useState)(`idle`);return(0,u.jsx)(o,{open:!0,title:`Delete process group?`,message:`Its processes are detached, not stopped.`,warning:`This cannot be undone.`,confirmLabel:`Delete`,variant:`destructive`,pending:e===`pending`,error:e===`failed`?`409 Conflict: the group is still referenced by a rule.`:void 0,onConfirm:()=>{t(`pending`),setTimeout(()=>t(`failed`),800)},onCancel:()=>t(`idle`)})}},m={parameters:{docs:{description:{story:"`reason` adds a text field. While it is `required` and blank the confirm button stays disabled; `onConfirm` receives the trimmed text."}}},render:()=>{let[e,t]=(0,l.useState)(null);return(0,u.jsxs)(`div`,{className:`space-y-3`,children:[(0,u.jsx)(o,{open:!0,title:`Reject 3 approval requests?`,message:`The requesters are notified with your reason.`,confirmLabel:`Reject`,variant:`destructive`,reason:{label:`Rejection reason`,placeholder:`Why is this being rejected?`,required:!0},onConfirm:e=>t(e??``),onCancel:()=>t(null)}),(0,u.jsxs)(`p`,{className:`text-sm text-muted-foreground`,children:[`Submitted reason: `,e??`none`]})]})}},h={parameters:{docs:{description:{story:"`confirmWithReason` resolves `{ reason }` when confirmed and `null` when cancelled, so `if (answer)` is the confirmed branch."}}},render:()=>{let{confirmWithReason:e,dialog:t}=s(),[n,r]=(0,l.useState)(null);return(0,u.jsxs)(`div`,{className:`space-y-3`,children:[(0,u.jsx)(i,{onClick:async()=>{let t=await e({title:`Reject this request?`,confirmLabel:`Reject`,variant:`destructive`,reason:{label:`Reason`,required:!0}});t&&r(t.reason)},children:`Reject`}),(0,u.jsxs)(`p`,{className:`text-sm text-muted-foreground`,children:[`Last reason: `,n??`none`]}),t]})}},g={parameters:{docs:{description:{story:"`useConfirm` returns a promise-based `confirm` and the dialog to render. The promise resolves true on confirm and false on cancel, Escape or close."}}},render:()=>{let{confirm:e,dialog:t}=s(),[n,r]=(0,l.useState)(0);return(0,u.jsxs)(`div`,{className:`space-y-3`,children:[(0,u.jsx)(i,{onClick:async()=>{await e({title:`Run against staging?`,warning:`Custom SQL functions may change data or consume a generated value.`,confirmLabel:`Run`})&&r(e=>e+1)},children:`Run`}),(0,u.jsxs)(`p`,{className:`text-sm text-muted-foreground`,children:[`Runs: `,n]}),t]})}},_=[`Playground`,`PendingAndError`,`RequiredReason`,`PromiseHookWithReason`,`PromiseHook`],f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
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
        story: "\`reason\` adds a text field. While it is \`required\` and blank the confirm button stays disabled; \`onConfirm\` receives the trimmed text."
      }
    }
  },
  render: () => {
    const [submitted, setSubmitted] = useState<string | null>(null);
    return <div className="space-y-3">
        <ConfirmDialog open title="Reject 3 approval requests?" message="The requesters are notified with your reason." confirmLabel="Reject" variant="destructive" reason={{
        label: "Rejection reason",
        placeholder: "Why is this being rejected?",
        required: true
      }} onConfirm={reason => setSubmitted(reason ?? "")} onCancel={() => setSubmitted(null)} />
        <p className="text-sm text-muted-foreground">Submitted reason: {submitted ?? "none"}</p>
      </div>;
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "\`confirmWithReason\` resolves \`{ reason }\` when confirmed and \`null\` when cancelled, so \`if (answer)\` is the confirmed branch."
      }
    }
  },
  render: () => {
    const {
      confirmWithReason,
      dialog
    } = useConfirm();
    const [reason, setReason] = useState<string | null>(null);
    return <div className="space-y-3">
        <Button onClick={async () => {
        const answer = await confirmWithReason({
          title: "Reject this request?",
          confirmLabel: "Reject",
          variant: "destructive",
          reason: {
            label: "Reason",
            required: true
          }
        });
        if (answer) setReason(answer.reason);
      }}>
          Reject
        </Button>
        <p className="text-sm text-muted-foreground">Last reason: {reason ?? "none"}</p>
        {dialog}
      </div>;
  }
}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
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
}`,...g.parameters?.docs?.source}}}})))()}v();export{p as PendingAndError,f as Playground,g as PromiseHook,h as PromiseHookWithReason,m as RequiredReason,_ as __namedExportsOrder,d as default};