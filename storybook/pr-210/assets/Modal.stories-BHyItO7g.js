import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{t as r}from"./react-dom-Dlw-Hk_P.js";import{n as i,t as a}from"./button-ASvsVwaf.js";import{i as o,r as s}from"./loading-DGvF0cjn.js";import{c,s as l}from"./modalStack-BLVk2qQj.js";import{r as u,t as d}from"./Modal-CBO3yTWJ.js";import{n as f,t as p}from"./InputField-BU6jtJYx.js";import{r as m}from"./collections-CwGo4MXl.js";import{c as ee,d as h,i as g,l as _,n as v,o as y,r as te,s as b,t as ne,u as re}from"./Toast-B5D0WDEC.js";function x(){let e=(0,S.useContext)(C);if(!e)throw Error(`useModal must be used within a <ModalProvider>`);return e}var S,C;function w(){return(w=e((()=>{S=t(),C=(0,S.createContext)(null)})))()}function ie(e){return`clicky.modal.${encodeURIComponent(e)}:`}function T(e,t){window.sessionStorage.setItem(e,JSON.stringify({...t,version:k}))}function ae(e){let t=window.sessionStorage;return Array.from({length:t.length},(e,n)=>t.key(n)).filter(t=>t!==null&&t.startsWith(e))}function E(e,t){let n=O(e),r=Object.hasOwn(t,n.formKey)?t[n.formKey]:void 0;if(!r?.recovery)throw Error(`The saved form is unavailable`);return{form:r,record:n,draft:r.recovery.restore(n.draft)}}function D(e){T(e,{...O(e),status:`rejected`})}function O(e){let t=window.sessionStorage.getItem(e);if(t===null)throw Error(`Saved draft is missing`);let n=JSON.parse(t);if(!m(n)||n.version!==k||typeof n.formKey!=`string`||!m(n.draft)||n.status!==`pending`&&n.status!==`rejected`)throw Error(`Invalid saved draft`);return{version:k,formKey:n.formKey,draft:n.draft,status:n.status}}var k;function A(){return(A=e((()=>{k=1})))()}function j(e,t){let n=new Map,r=[];try{for(let i of ae(e))try{let{form:e,record:r,draft:a}=E(i,t);n.set(i,{id:i,storageKey:i,formKey:r.formKey,form:e,initialDraft:a,state:`recoverable`,error:r.status===`pending`?re:b})}catch{r.push({storageKey:i,message:`Could not restore a saved draft.`})}}catch{Object.values(t).some(e=>e.recovery)&&r.push({message:`Could not read saved drafts from this tab.`})}return{modals:n,entries:Array.from(n.values()),notices:r}}function M(e){return(0,F.jsx)(oe,{...e},e.scope)}function oe({scope:e,forms:t,children:n}){let r=ie(e),i=(0,N.useContext)(te),o=(0,N.useRef)(!1),[s]=(0,N.useState)(()=>j(r,t)),l=(0,N.useRef)(s.modals),[u,d]=(0,N.useState)(s.entries),[f,p]=(0,N.useState)(s.notices),m=(0,N.useCallback)(e=>{l.current.set(e.id,e),d(Array.from(l.current.values()))},[]);(0,N.useLayoutEffect)(()=>(o.current=!0,()=>{o.current=!1}),[]);let h=(0,N.useCallback)((e,n)=>{let i=Object.hasOwn(t,e)?t[e]:void 0;if(!i)throw Error(`Modal form "${e}" is not registered`);let a=r+crypto.getRandomValues(new Uint32Array(4)).join(`-`);m({id:a,formKey:e,form:i,initialDraft:n,state:`open`})},[t,r,m]),g=(0,N.useMemo)(()=>({openModal:h}),[h]);function v(e){try{window.sessionStorage.removeItem(e),p(t=>t.filter(t=>t.storageKey!==e))}catch{p(t=>[...t.filter(t=>t.storageKey!==e),{storageKey:e,message:`Could not clear the saved draft from this tab.`}])}}function y(e){e.storageKey&&v(e.storageKey),l.current.delete(e.id),d(Array.from(l.current.values()))}async function b(e,{draft:t,request:n,toast:r,onSuccess:a}){let s=l.current.get(e);if(!o.current||s?.state!==`open`)return;if(r&&!i)throw Error(`A submission with a toast needs a <ToastProvider> above the <ModalProvider>`);let{error:c,...u}=s,{form:d,formKey:f}=u,p={...u,state:`pending`,toasted:!!r};if(d.recovery)try{T(e,{formKey:f,draft:d.recovery.serialize(t),status:`pending`}),p.storageKey=e}catch{m({...s,error:`Could not save the draft in this tab.`});return}m(p);let h=r&&i?await i.track({...r,request:n,onFailure:()=>o.current}):await ee(n);if(!o.current)return;if(h.status===`success`){y(p),await a?.(h.value);return}let g=_(h);if(p.storageKey&&h.status===`rejected`)try{D(p.storageKey)}catch{g+=` Could not save the submission result in this tab.`}m({...p,state:`open`,error:g})}return(0,F.jsxs)(C.Provider,{value:g,children:[n,u.map(e=>e.state!==`recoverable`&&(0,F.jsx)(e.form.Form,{initialDraft:e.initialDraft,submit:t=>b(e.id,t),modalProps:{open:!0,onClose:()=>{let t=l.current.get(e.id);t?.state===`open`&&y(t)},title:e.form.title,minimized:e.state===`pending`,error:e.error}},e.id)),typeof document<`u`&&(0,P.createPortal)((0,F.jsxs)(`div`,{className:`pointer-events-none fixed inset-x-4 bottom-4 flex max-h-[50dvh] flex-col gap-density-2 overflow-auto sm:left-auto sm:w-80`,style:{zIndex:c.popover},children:[u.map(e=>e.state!==`open`&&!(e.state===`pending`&&e.toasted)&&(0,F.jsx)(se,{entry:e,onRestore:()=>m({...e,state:`open`}),onDiscard:()=>y(e)},e.id)),f.map(({storageKey:e,message:t})=>(0,F.jsxs)(`div`,{className:`${L} pointer-events-auto`,children:[(0,F.jsx)(`div`,{role:`alert`,children:t}),e&&(0,F.jsx)(a,{type:`button`,size:`sm`,variant:`outline`,className:`mt-density-2`,onClick:()=>v(e),children:`Discard saved draft`})]},e??t))]}),document.body)]})}function se({entry:e,onRestore:t,onDiscard:n}){return e.state===`pending`?(0,F.jsxs)(`div`,{"data-slot":`modal-submission-card`,role:`status`,className:`${R} flex items-center gap-density-2`,children:[(0,F.jsx)(s,{className:`size-4 motion-reduce:hidden`}),(0,F.jsxs)(`div`,{className:`min-w-0`,children:[(0,F.jsx)(`div`,{className:`wrap-break-word font-medium`,children:e.form.title}),(0,F.jsx)(`div`,{className:`opacity-80`,children:`Submitting…`})]})]}):(0,F.jsxs)(`div`,{"data-slot":`modal-submission-card`,className:`${L} pointer-events-auto`,children:[(0,F.jsx)(`div`,{className:`wrap-break-word font-medium`,children:e.form.title}),(0,F.jsx)(`div`,{className:`text-muted-foreground`,children:e.error===`Submission outcome unknown. Check whether the change was applied before retrying.`?h:`Submission rejected`}),(0,F.jsxs)(`div`,{className:`mt-density-2 flex flex-wrap gap-density-2`,children:[(0,F.jsx)(a,{type:`button`,size:`sm`,variant:`outline`,onClick:t,children:`Restore draft`}),(0,F.jsx)(a,{type:`button`,size:`sm`,variant:`ghost`,onClick:n,children:`Discard`})]})]})}var N,P,F,I,L,R;function z(){return(z=e((()=>{N=t(),P=r(),i(),o(),w(),A(),y(),g(),l(),F=n(),I=`w-full rounded-lg border px-density-3 py-density-2 text-sm shadow-lg`,L=`${I} border-border bg-popover text-popover-foreground`,R=`${I} border-primary bg-primary text-primary-foreground`;try{M.displayName=`ModalProvider`,M.__docgenInfo={description:``,displayName:`ModalProvider`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/overlay/ModalProvider.tsx`,methods:[],props:{scope:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/overlay/ModalProvider.tsx`,name:`TypeLiteral`}],description:`Namespace specific to the app, account and workspace.`,name:`scope`,required:!0,tags:{},type:{name:`string`}},forms:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/overlay/ModalProvider.tsx`,name:`TypeLiteral`}],description:``,name:`forms`,required:!0,tags:{},type:{name:`Readonly<Record<string, ModalFormDefinition>>`}}},tags:{}}}catch{}})))()}function ce({modalProps:e,initialDraft:t,submit:n}){let[r,i]=(0,B.useState)(String(t.name)),o=(0,B.useId)(),s=(0,B.useId)(),c=r.trim()!==``;return(0,V.jsx)(d,{...e,footer:(0,V.jsxs)(`div`,{className:`flex justify-end gap-density-2`,children:[(0,V.jsx)(a,{type:`button`,variant:`outline`,onClick:e.onClose,children:`Cancel`}),(0,V.jsx)(a,{type:`submit`,form:o,disabled:!c,children:`Save`})]}),children:(0,V.jsxs)(`form`,{id:o,className:`space-y-density-2`,onSubmit:e=>{if(e.preventDefault(),!c)return;let i={name:r.trim()};n({draft:i,...t.toast?{toast:{pending:`Renaming to ${i.name}…`,success:e=>({message:`Renamed to ${e}`,tone:`success`})}}:{},request:()=>new Promise(e=>{window.setTimeout(()=>{e(i.name.toLowerCase()===`taken`?{status:`rejected`,error:`A report named “Taken” already exists.`}:{status:`success`,value:i.name})},5e3)})})},children:[(0,V.jsx)(`label`,{className:`block text-sm font-medium`,htmlFor:s,children:`Report name`}),(0,V.jsx)(p,{id:s,required:!0,value:r,onChange:i})]})})}function le({onNavigate:e}){let{openModal:t}=x();return(0,V.jsxs)(`div`,{className:`flex flex-wrap gap-density-2`,children:[(0,V.jsx)(a,{type:`button`,onClick:()=>t(`renameReport`,{name:`Weekly report`}),children:`Rename report`}),(0,V.jsx)(a,{type:`button`,variant:`outline`,onClick:e,children:`View activity`})]})}function ue(){let{openModal:e}=x();return(0,V.jsx)(a,{type:`button`,onClick:()=>e(`renameReport`,{name:`Weekly report`,toast:!0}),children:`Rename report`})}var B,V,H,U,W,G,K,q,J,Y,X,Z,Q;function $(){return($=e((()=>{B=t(),i(),f(),u(),z(),v(),w(),V=n(),H={title:`Overlay/Modal`,component:d,args:{open:!0,title:`Confirm action`,size:`md`,closeOnBackdrop:!1,closeOnEsc:!0,hideClose:!1,expandable:!0,onClose:()=>void 0,children:(0,V.jsx)(`p`,{className:`text-sm`,children:`Are you sure you want to proceed?`})},argTypes:{size:{control:`inline-radio`,options:[`sm`,`md`,`lg`,`xl`,`full`],description:`Width/height preset for the dialog panel.`,table:{category:`Layout`,defaultValue:{summary:`md`}}},title:{control:`text`,table:{category:`Layout`}},open:{control:`boolean`,description:`Controls whether the modal is mounted.`,table:{category:`State`}},closeOnBackdrop:{control:`boolean`,description:`Close when the backdrop is clicked. Off by default.`,table:{category:`Behavior`,defaultValue:{summary:`false`}}},closeOnEsc:{control:`boolean`,description:`Close when Escape is pressed.`,table:{category:`Behavior`,defaultValue:{summary:`true`}}},hideClose:{control:`boolean`,description:`Hide the header close button.`,table:{category:`Behavior`}},expandable:{control:`boolean`,description:`Show the expand/restore-to-fullscreen button.`,table:{category:`Behavior`,defaultValue:{summary:`true`}}},confirmClose:{control:`boolean`,description:`Guard every close path behind a discard-confirmation prompt; onClose only fires once confirmed. Pass an options object to customise the copy.`,table:{category:`Behavior`,defaultValue:{summary:`false`}}},onClose:{control:!1,table:{category:`Events`}},children:{control:!1,table:{category:`Content`}},footer:{control:!1,table:{category:`Content`}},headerSlot:{control:!1,table:{category:`Content`}}},parameters:{docs:{description:{component:`Centered modal overlay with an optional header, footer, backdrop/Escape closing, focus restoration, and built-in expand-to-fullscreen behavior.

**When to use**
- Confirmations, short forms, and row-detail panels that should trap focus.
- Prefer \`size="sm"\` for confirmations and \`lg\`/\`xl\` for detail content; users can expand to fullscreen when \`expandable\` is on.

**Behavior**
- Closes on Escape (\`closeOnEsc\`, on by default) and the close button; backdrop click is opt-in via \`closeOnBackdrop\`.
- Nests cleanly: a modal opened over another renders above it without hiding it, and Escape closes one layer at a time (topmost first).
- Restores focus to the previously-focused element on close.
- When \`title\` is a string it becomes the dialog's accessible label.
- Below 640px, the modal becomes a full mobile page: it slides over the previous view, uses a back-navigation header, and keeps its header and footer pinned while the body scrolls.

**Usage**
\`\`\`tsx
const [open, setOpen] = useState(false);
<Modal open={open} onClose={() => setOpen(false)} title="Delete item" size="sm"
  footer={<button onClick={() => setOpen(false)}>Cancel</button>}>
  <p>This action cannot be undone.</p>
</Modal>
\`\`\`

The **Playground** story renders the modal open inline so the controls drive it directly; the other stories show the trigger-button pattern you'll use in real apps.`}}}},U={parameters:{docs:{description:{story:"The modal is rendered open inside the story canvas so every prop in the controls panel takes effect immediately. Toggle `expandable`, `hideClose`, and `size` to see the header and panel respond."}}},render:e=>(0,V.jsx)(d,{...e,children:e.children??(0,V.jsx)(`p`,{className:`text-sm`,children:`Are you sure you want to proceed?`})})},W={render:()=>{let[e,t]=(0,B.useState)(!1);return(0,V.jsxs)(V.Fragment,{children:[(0,V.jsx)(`button`,{className:`px-3 py-1.5 rounded-md bg-primary text-primary-foreground`,onClick:()=>t(!0),children:`Open modal`}),(0,V.jsx)(d,{open:e,onClose:()=>t(!1),title:`Confirm action`,children:(0,V.jsx)(`p`,{className:`text-sm`,children:`Are you sure you want to proceed?`})})]})}},G={render:()=>{let[e,t]=(0,B.useState)(!1);return(0,V.jsxs)(V.Fragment,{children:[(0,V.jsx)(`button`,{className:`px-3 py-1.5 rounded-md bg-primary text-primary-foreground`,onClick:()=>t(!0),children:`Open modal with footer`}),(0,V.jsx)(d,{open:e,onClose:()=>t(!1),title:`Delete item`,size:`sm`,footer:(0,V.jsxs)(`div`,{className:`flex justify-end gap-density-2`,children:[(0,V.jsx)(`button`,{className:`px-3 py-1 text-sm`,onClick:()=>t(!1),children:`Cancel`}),(0,V.jsx)(`button`,{className:`px-3 py-1 text-sm rounded bg-red-500 text-white`,onClick:()=>t(!1),children:`Delete`})]}),children:(0,V.jsx)(`p`,{className:`text-sm`,children:`This action cannot be undone.`})})]})}},K={parameters:{viewport:{defaultViewport:`mobile1`},docs:{description:{story:`On mobile the modal becomes a borderless, shadowless page with back navigation. Its header and footer stay visible while this long form scrolls inside the body.`}}},render:()=>(0,V.jsx)(d,{open:!0,onClose:()=>{},title:`Run capture`,size:`lg`,footer:(0,V.jsxs)(`div`,{className:`flex flex-wrap justify-end gap-density-2`,children:[(0,V.jsx)(`button`,{className:`rounded-md border border-border px-3 py-1 text-sm`,children:`Cancel`}),(0,V.jsx)(`button`,{className:`rounded-md bg-primary px-3 py-1 text-sm text-primary-foreground`,children:`Run capture`})]}),children:(0,V.jsx)(`div`,{className:`grid grid-cols-1 gap-density-3 sm:grid-cols-2`,children:Array.from({length:18},(e,t)=>(0,V.jsxs)(`label`,{className:`flex min-w-0 flex-col gap-1 text-sm`,children:[(0,V.jsxs)(`span`,{className:`font-medium`,children:[`Field `,t+1]}),(0,V.jsx)(`input`,{className:`min-w-0 rounded-md border border-border px-2 py-1.5`,defaultValue:`Responsive value`})]},t))})})},q={parameters:{docs:{description:{story:"With `confirmClose` set, the close button, Escape, and backdrop all surface a discard prompt; `onClose` runs only after the user confirms. Use it to guard modals holding unsaved edits."}}},render:()=>{let[e,t]=(0,B.useState)(!1);return(0,V.jsxs)(V.Fragment,{children:[(0,V.jsx)(`button`,{className:`px-3 py-1.5 rounded-md bg-primary text-primary-foreground`,onClick:()=>t(!0),children:`Open guarded modal`}),(0,V.jsx)(d,{open:e,onClose:()=>t(!1),title:`Edit context`,size:`lg`,confirmClose:{title:`Discard this context?`,message:`The endpoints you configured haven't been saved yet.`,confirmLabel:`Discard`,cancelLabel:`Keep editing`},children:(0,V.jsx)(`p`,{className:`text-sm`,children:`Try the close button, Escape, or clicking the backdrop.`})})]})}},J={render:()=>{let[e,t]=(0,B.useState)(!1);return(0,V.jsxs)(V.Fragment,{children:[(0,V.jsx)(`button`,{className:`px-3 py-1.5 rounded-md bg-primary text-primary-foreground`,onClick:()=>t(!0),children:`Open expandable modal`}),(0,V.jsx)(d,{open:e,onClose:()=>t(!1),title:`Row detail`,size:`lg`,children:(0,V.jsx)(`p`,{className:`text-sm`,children:`Use the expand icon in the header to toggle between the configured size and fullscreen.`})})]})}},Y={renameReport:{title:`Rename report`,Form:ce,recovery:{serialize:e=>({name:String(e.name)}),restore:e=>{if(e&&typeof e==`object`&&`name`in e&&typeof e.name==`string`)return{name:e.name};throw Error(`Invalid report draft`)}}}},X={parameters:{docs:{description:{story:"Mount `ModalProvider` above the route outlet. Register the hosted form once and use `useModal().openModal(formKey, initialDraft)` to open it. Spread its `modalProps` into `Modal` and keep the draft in the hosted form so inputs survive minimization.\n\nGive forms that support reload recovery a `recovery` codec. The provider saves the fields selected by `serialize` before dispatch and validates them with `restore` after reload. Use a scope tied to the app, account, and workspace.\n\nSave to see the pending card. Use the name `Taken` for a server rejection, or refresh while submitting to restore the draft with an unknown outcome."}}},render:function(){let[e,t]=(0,B.useState)(!1);return(0,V.jsx)(M,{scope:`storybook:demo:reports`,forms:Y,children:e?(0,V.jsxs)(`div`,{className:`space-y-density-2`,children:[(0,V.jsx)(`h2`,{className:`font-semibold`,children:`Report activity`}),(0,V.jsx)(a,{type:`button`,variant:`outline`,onClick:()=>t(!1),children:`Back to reports`})]}):(0,V.jsx)(le,{onNavigate:()=>t(!0)})})}},Z={parameters:{docs:{description:{story:"Give a submission a `toast` and put a `ToastProvider` above the `ModalProvider`: the dialog becomes a toast that turns into the result. A failure reopens the dialog with its draft. Use the name `Taken` to see that."}}},render:()=>(0,V.jsx)(ne,{children:(0,V.jsx)(M,{scope:`storybook:demo:toast-reports`,forms:Y,children:(0,V.jsx)(ue,{})})})},Q=[`Playground`,`Default`,`WithFooter`,`MobileScrollable`,`ConfirmClose`,`Expandable`,`OptimisticSubmission`,`DialogToToast`],U.parameters={...U.parameters,docs:{...U.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "The modal is rendered open inside the story canvas so every prop in the controls panel takes effect immediately. Toggle \`expandable\`, \`hideClose\`, and \`size\` to see the header and panel respond."
      }
    }
  },
  render: args => <Modal {...args}>
      {args.children ?? <p className="text-sm">Are you sure you want to proceed?</p>}
    </Modal>
}`,...U.parameters?.docs?.source}}},W.parameters={...W.parameters,docs:{...W.parameters?.docs,source:{originalSource:`{
  render: () => {
    const [open, setOpen] = useState(false);
    return <>
        <button className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground" onClick={() => setOpen(true)}>
          Open modal
        </button>
        <Modal open={open} onClose={() => setOpen(false)} title="Confirm action">
          <p className="text-sm">Are you sure you want to proceed?</p>
        </Modal>
      </>;
  }
}`,...W.parameters?.docs?.source}}},G.parameters={...G.parameters,docs:{...G.parameters?.docs,source:{originalSource:`{
  render: () => {
    const [open, setOpen] = useState(false);
    return <>
        <button className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground" onClick={() => setOpen(true)}>
          Open modal with footer
        </button>
        <Modal open={open} onClose={() => setOpen(false)} title="Delete item" size="sm" footer={<div className="flex justify-end gap-density-2">
              <button className="px-3 py-1 text-sm" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button className="px-3 py-1 text-sm rounded bg-red-500 text-white" onClick={() => setOpen(false)}>
                Delete
              </button>
            </div>}>
          <p className="text-sm">This action cannot be undone.</p>
        </Modal>
      </>;
  }
}`,...G.parameters?.docs?.source}}},K.parameters={...K.parameters,docs:{...K.parameters?.docs,source:{originalSource:`{
  parameters: {
    viewport: {
      defaultViewport: "mobile1"
    },
    docs: {
      description: {
        story: "On mobile the modal becomes a borderless, shadowless page with back navigation. Its header and footer stay visible while this long form scrolls inside the body."
      }
    }
  },
  render: () => <Modal open onClose={() => {}} title="Run capture" size="lg" footer={<div className="flex flex-wrap justify-end gap-density-2">
          <button className="rounded-md border border-border px-3 py-1 text-sm">Cancel</button>
          <button className="rounded-md bg-primary px-3 py-1 text-sm text-primary-foreground">
            Run capture
          </button>
        </div>}>
      <div className="grid grid-cols-1 gap-density-3 sm:grid-cols-2">
        {Array.from({
        length: 18
      }, (_, index) => <label key={index} className="flex min-w-0 flex-col gap-1 text-sm">
            <span className="font-medium">Field {index + 1}</span>
            <input className="min-w-0 rounded-md border border-border px-2 py-1.5" defaultValue="Responsive value" />
          </label>)}
      </div>
    </Modal>
}`,...K.parameters?.docs?.source}}},q.parameters={...q.parameters,docs:{...q.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "With \`confirmClose\` set, the close button, Escape, and backdrop all surface a discard prompt; \`onClose\` runs only after the user confirms. Use it to guard modals holding unsaved edits."
      }
    }
  },
  render: () => {
    const [open, setOpen] = useState(false);
    return <>
        <button className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground" onClick={() => setOpen(true)}>
          Open guarded modal
        </button>
        <Modal open={open} onClose={() => setOpen(false)} title="Edit context" size="lg" confirmClose={{
        title: "Discard this context?",
        message: "The endpoints you configured haven't been saved yet.",
        confirmLabel: "Discard",
        cancelLabel: "Keep editing"
      }}>
          <p className="text-sm">Try the close button, Escape, or clicking the backdrop.</p>
        </Modal>
      </>;
  }
}`,...q.parameters?.docs?.source}}},J.parameters={...J.parameters,docs:{...J.parameters?.docs,source:{originalSource:`{
  render: () => {
    const [open, setOpen] = useState(false);
    return <>
        <button className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground" onClick={() => setOpen(true)}>
          Open expandable modal
        </button>
        <Modal open={open} onClose={() => setOpen(false)} title="Row detail" size="lg">
          <p className="text-sm">
            Use the expand icon in the header to toggle between the configured size and fullscreen.
          </p>
        </Modal>
      </>;
  }
}`,...J.parameters?.docs?.source}}},X.parameters={...X.parameters,docs:{...X.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: ["Mount \`ModalProvider\` above the route outlet. Register the hosted form once and use \`useModal().openModal(formKey, initialDraft)\` to open it. Spread its \`modalProps\` into \`Modal\` and keep the draft in the hosted form so inputs survive minimization.", "", "Give forms that support reload recovery a \`recovery\` codec. The provider saves the fields selected by \`serialize\` before dispatch and validates them with \`restore\` after reload. Use a scope tied to the app, account, and workspace.", "", 'Save to see the pending card. Use the name \`Taken\` for a server rejection, or refresh while submitting to restore the draft with an unknown outcome.'].join("\\n")
      }
    }
  },
  render: function OptimisticSubmissionStory() {
    const [activity, setActivity] = useState(false);
    return <ModalProvider scope="storybook:demo:reports" forms={reportForms}>
        {activity ? <div className="space-y-density-2">
            <h2 className="font-semibold">Report activity</h2>
            <Button type="button" variant="outline" onClick={() => setActivity(false)}>
              Back to reports
            </Button>
          </div> : <ReportPage onNavigate={() => setActivity(true)} />}
      </ModalProvider>;
  }
}`,...X.parameters?.docs?.source}}},Z.parameters={...Z.parameters,docs:{...Z.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "Give a submission a \`toast\` and put a \`ToastProvider\` above the \`ModalProvider\`: the dialog becomes a toast that turns into the result. A failure reopens the dialog with its draft. Use the name \`Taken\` to see that."
      }
    }
  },
  render: () => <ToastProvider>
      <ModalProvider scope="storybook:demo:toast-reports" forms={reportForms}>
        <RenameWithToast />
      </ModalProvider>
    </ToastProvider>
}`,...Z.parameters?.docs?.source}}}})))()}$();export{q as ConfirmClose,W as Default,Z as DialogToToast,J as Expandable,K as MobileScrollable,X as OptimisticSubmission,U as Playground,G as WithFooter,Q as __namedExportsOrder,H as default};