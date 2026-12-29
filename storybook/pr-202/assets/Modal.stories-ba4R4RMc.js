import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{t as r}from"./react-dom-Dlw-Hk_P.js";import{n as i,t as a}from"./button-C3KSLvnR.js";import{i as o,r as s}from"./loading-CD61S6R0.js";import{c,s as l}from"./modalStack-BJP4s5CP.js";import{r as u,t as d}from"./Modal-BA66gfvh.js";import{n as f,t as p}from"./InputField-1vz9ZuQf.js";import{r as m}from"./collections-CwGo4MXl.js";import{c as ee,d as h,i as g,l as te,n as _,o as v,r as ne,s as re,t as y,u as ie}from"./Toast-C9_QGzyJ.js";function b(){let e=(0,x.useContext)(S);if(!e)throw Error(`useModal must be used within a <ModalProvider>`);return e}var x,S;function C(){return(C=e((()=>{x=t(),S=(0,x.createContext)(null)})))()}function ae(e){return`clicky.modal.${encodeURIComponent(e)}:`}function w(e,t){window.sessionStorage.setItem(e,JSON.stringify({...t,version:k}))}function T(e){let t=window.sessionStorage;return Array.from({length:t.length},(e,n)=>t.key(n)).filter(t=>t!==null&&t.startsWith(e))}function E(e,t){let n=O(e),r=Object.hasOwn(t,n.formKey)?t[n.formKey]:void 0;if(!r?.recovery)throw Error(`The saved form is unavailable`);return{form:r,record:n,draft:r.recovery.restore(n.draft)}}function D(e){w(e,{...O(e),status:`rejected`})}function O(e){let t=window.sessionStorage.getItem(e);if(t===null)throw Error(`Saved draft is missing`);let n=JSON.parse(t);if(!m(n)||n.version!==k||typeof n.formKey!=`string`||!m(n.draft)||n.status!==`pending`&&n.status!==`rejected`)throw Error(`Invalid saved draft`);return{version:k,formKey:n.formKey,draft:n.draft,status:n.status}}var k;function A(){return(A=e((()=>{k=1})))()}function j(e){return(0,P.jsx)(oe,{...e},e.scope)}function oe({scope:e,forms:t,children:n}){let r=ae(e),i=(0,M.useRef)(t);(0,M.useLayoutEffect)(()=>{i.current=t},[t]);let o=(0,M.useContext)(ne),s=(0,M.useRef)(!1),l=(0,M.useRef)(new Map),[u,d]=(0,M.useState)([]),[f,p]=(0,M.useState)([]),m=(0,M.useCallback)(e=>{l.current.set(e.id,e),d(Array.from(l.current.values()))},[]);(0,M.useLayoutEffect)(()=>(s.current=!0,()=>{s.current=!1}),[]),(0,M.useEffect)(()=>{let e=[];try{for(let t of T(r))try{let{form:e,record:n,draft:r}=E(t,i.current);m({id:t,storageKey:t,formKey:n.formKey,form:e,initialDraft:r,state:`recoverable`,error:n.status===`pending`?ie:re})}catch{e.push({storageKey:t,message:`Could not restore a saved draft.`})}}catch{Object.values(i.current).some(e=>e.recovery)&&e.push({message:`Could not read saved drafts from this tab.`})}p(e)},[r,m]);let h=(0,M.useCallback)((e,n)=>{let i=Object.hasOwn(t,e)?t[e]:void 0;if(!i)throw Error(`Modal form "${e}" is not registered`);let a=r+crypto.getRandomValues(new Uint32Array(4)).join(`-`);m({id:a,formKey:e,form:i,initialDraft:n,state:`open`})},[t,r,m]),g=(0,M.useMemo)(()=>({openModal:h}),[h]);function _(e){try{window.sessionStorage.removeItem(e),p(t=>t.filter(t=>t.storageKey!==e))}catch{p(t=>[...t.filter(t=>t.storageKey!==e),{storageKey:e,message:`Could not clear the saved draft from this tab.`}])}}function v(e){e.storageKey&&_(e.storageKey),l.current.delete(e.id),d(Array.from(l.current.values()))}async function y(e,{draft:t,request:n,toast:r,onSuccess:i}){let a=l.current.get(e);if(!s.current||a?.state!==`open`)return;if(r&&!o)throw Error(`A submission with a toast needs a <ToastProvider> above the <ModalProvider>`);let{error:c,...u}=a,{form:d,formKey:f}=u,p={...u,state:`pending`,toasted:!!r};if(d.recovery)try{w(e,{formKey:f,draft:d.recovery.serialize(t),status:`pending`}),p.storageKey=e}catch{m({...a,error:`Could not save the draft in this tab.`});return}m(p);let h=r&&o?await o.track({...r,request:n,onFailure:()=>s.current}):await ee(n);if(!s.current)return;if(h.status===`success`){v(p),await i?.(h.value);return}let g=te(h);if(p.storageKey&&h.status===`rejected`)try{D(p.storageKey)}catch{g+=` Could not save the submission result in this tab.`}m({...p,state:`open`,error:g})}return(0,P.jsxs)(S.Provider,{value:g,children:[n,u.map(e=>e.state!==`recoverable`&&(0,P.jsx)(e.form.Form,{initialDraft:e.initialDraft,submit:t=>y(e.id,t),modalProps:{open:!0,onClose:()=>{let t=l.current.get(e.id);t?.state===`open`&&v(t)},title:e.form.title,minimized:e.state===`pending`,error:e.error}},e.id)),typeof document<`u`&&(0,N.createPortal)((0,P.jsxs)(`div`,{className:`pointer-events-none fixed inset-x-4 bottom-4 flex max-h-[50dvh] flex-col gap-density-2 overflow-auto sm:left-auto sm:w-80`,style:{zIndex:c.popover},children:[u.map(e=>e.state!==`open`&&!(e.state===`pending`&&e.toasted)&&(0,P.jsx)(se,{entry:e,onRestore:()=>m({...e,state:`open`}),onDiscard:()=>v(e)},e.id)),f.map(({storageKey:e,message:t})=>(0,P.jsxs)(`div`,{className:`${I} pointer-events-auto`,children:[(0,P.jsx)(`div`,{role:`alert`,children:t}),e&&(0,P.jsx)(a,{type:`button`,size:`sm`,variant:`outline`,className:`mt-density-2`,onClick:()=>_(e),children:`Discard saved draft`})]},e??t))]}),document.body)]})}function se({entry:e,onRestore:t,onDiscard:n}){return e.state===`pending`?(0,P.jsxs)(`div`,{"data-slot":`modal-submission-card`,role:`status`,className:`${L} flex items-center gap-density-2`,children:[(0,P.jsx)(s,{className:`size-4 motion-reduce:hidden`}),(0,P.jsxs)(`div`,{className:`min-w-0`,children:[(0,P.jsx)(`div`,{className:`wrap-break-word font-medium`,children:e.form.title}),(0,P.jsx)(`div`,{className:`opacity-80`,children:`Submitting…`})]})]}):(0,P.jsxs)(`div`,{"data-slot":`modal-submission-card`,className:`${I} pointer-events-auto`,children:[(0,P.jsx)(`div`,{className:`wrap-break-word font-medium`,children:e.form.title}),(0,P.jsx)(`div`,{className:`text-muted-foreground`,children:e.error===`Submission outcome unknown. Check whether the change was applied before retrying.`?h:`Submission rejected`}),(0,P.jsxs)(`div`,{className:`mt-density-2 flex flex-wrap gap-density-2`,children:[(0,P.jsx)(a,{type:`button`,size:`sm`,variant:`outline`,onClick:t,children:`Restore draft`}),(0,P.jsx)(a,{type:`button`,size:`sm`,variant:`ghost`,onClick:n,children:`Discard`})]})]})}var M,N,P,F,I,L;function R(){return(R=e((()=>{M=t(),N=r(),i(),o(),C(),A(),v(),g(),l(),P=n(),F=`w-full rounded-lg border px-density-3 py-density-2 text-sm shadow-lg`,I=`${F} border-border bg-popover text-popover-foreground`,L=`${F} border-primary bg-primary text-primary-foreground`;try{j.displayName=`ModalProvider`,j.__docgenInfo={description:``,displayName:`ModalProvider`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/overlay/ModalProvider.tsx`,methods:[],props:{scope:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/overlay/ModalProvider.tsx`,name:`TypeLiteral`}],description:`Namespace specific to the app, account and workspace.`,name:`scope`,required:!0,tags:{},type:{name:`string`}},forms:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/overlay/ModalProvider.tsx`,name:`TypeLiteral`}],description:``,name:`forms`,required:!0,tags:{},type:{name:`Readonly<Record<string, ModalFormDefinition>>`}}},tags:{}}}catch{}})))()}function z({modalProps:e,initialDraft:t,submit:n}){let[r,i]=(0,B.useState)(String(t.name)),o=(0,B.useId)(),s=(0,B.useId)(),c=r.trim()!==``;return(0,V.jsx)(d,{...e,footer:(0,V.jsxs)(`div`,{className:`flex justify-end gap-density-2`,children:[(0,V.jsx)(a,{type:`button`,variant:`outline`,onClick:e.onClose,children:`Cancel`}),(0,V.jsx)(a,{type:`submit`,form:o,disabled:!c,children:`Save`})]}),children:(0,V.jsxs)(`form`,{id:o,className:`space-y-density-2`,onSubmit:e=>{if(e.preventDefault(),!c)return;let i={name:r.trim()};n({draft:i,...t.toast?{toast:{pending:`Renaming to ${i.name}…`,success:e=>({message:`Renamed to ${e}`,tone:`success`})}}:{},request:()=>new Promise(e=>{window.setTimeout(()=>{e(i.name.toLowerCase()===`taken`?{status:`rejected`,error:`A report named “Taken” already exists.`}:{status:`success`,value:i.name})},5e3)})})},children:[(0,V.jsx)(`label`,{className:`block text-sm font-medium`,htmlFor:s,children:`Report name`}),(0,V.jsx)(p,{id:s,required:!0,value:r,onChange:i})]})})}function ce({onNavigate:e}){let{openModal:t}=b();return(0,V.jsxs)(`div`,{className:`flex flex-wrap gap-density-2`,children:[(0,V.jsx)(a,{type:`button`,onClick:()=>t(`renameReport`,{name:`Weekly report`}),children:`Rename report`}),(0,V.jsx)(a,{type:`button`,variant:`outline`,onClick:e,children:`View activity`})]})}function le(){let{openModal:e}=b();return(0,V.jsx)(a,{type:`button`,onClick:()=>e(`renameReport`,{name:`Weekly report`,toast:!0}),children:`Rename report`})}var B,V,H,U,W,G,K,q,J,Y,X,Z,Q;function $(){return($=e((()=>{B=t(),i(),f(),u(),R(),_(),C(),V=n(),H={title:`Overlay/Modal`,component:d,args:{open:!0,title:`Confirm action`,size:`md`,closeOnBackdrop:!1,closeOnEsc:!0,hideClose:!1,expandable:!0,onClose:()=>void 0,children:(0,V.jsx)(`p`,{className:`text-sm`,children:`Are you sure you want to proceed?`})},argTypes:{size:{control:`inline-radio`,options:[`sm`,`md`,`lg`,`xl`,`full`],description:`Width/height preset for the dialog panel.`,table:{category:`Layout`,defaultValue:{summary:`md`}}},title:{control:`text`,table:{category:`Layout`}},open:{control:`boolean`,description:`Controls whether the modal is mounted.`,table:{category:`State`}},closeOnBackdrop:{control:`boolean`,description:`Close when the backdrop is clicked. Off by default.`,table:{category:`Behavior`,defaultValue:{summary:`false`}}},closeOnEsc:{control:`boolean`,description:`Close when Escape is pressed.`,table:{category:`Behavior`,defaultValue:{summary:`true`}}},hideClose:{control:`boolean`,description:`Hide the header close button.`,table:{category:`Behavior`}},expandable:{control:`boolean`,description:`Show the expand/restore-to-fullscreen button.`,table:{category:`Behavior`,defaultValue:{summary:`true`}}},confirmClose:{control:`boolean`,description:`Guard every close path behind a discard-confirmation prompt; onClose only fires once confirmed. Pass an options object to customise the copy.`,table:{category:`Behavior`,defaultValue:{summary:`false`}}},onClose:{control:!1,table:{category:`Events`}},children:{control:!1,table:{category:`Content`}},footer:{control:!1,table:{category:`Content`}},headerSlot:{control:!1,table:{category:`Content`}}},parameters:{docs:{description:{component:`Centered modal overlay with an optional header, footer, backdrop/Escape closing, focus restoration, and built-in expand-to-fullscreen behavior.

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

The **Playground** story renders the modal open inline so the controls drive it directly; the other stories show the trigger-button pattern you'll use in real apps.`}}}},U={parameters:{docs:{description:{story:"The modal is rendered open inside the story canvas so every prop in the controls panel takes effect immediately. Toggle `expandable`, `hideClose`, and `size` to see the header and panel respond."}}},render:e=>(0,V.jsx)(d,{...e,children:e.children??(0,V.jsx)(`p`,{className:`text-sm`,children:`Are you sure you want to proceed?`})})},W={render:()=>{let[e,t]=(0,B.useState)(!1);return(0,V.jsxs)(V.Fragment,{children:[(0,V.jsx)(`button`,{className:`px-3 py-1.5 rounded-md bg-primary text-primary-foreground`,onClick:()=>t(!0),children:`Open modal`}),(0,V.jsx)(d,{open:e,onClose:()=>t(!1),title:`Confirm action`,children:(0,V.jsx)(`p`,{className:`text-sm`,children:`Are you sure you want to proceed?`})})]})}},G={render:()=>{let[e,t]=(0,B.useState)(!1);return(0,V.jsxs)(V.Fragment,{children:[(0,V.jsx)(`button`,{className:`px-3 py-1.5 rounded-md bg-primary text-primary-foreground`,onClick:()=>t(!0),children:`Open modal with footer`}),(0,V.jsx)(d,{open:e,onClose:()=>t(!1),title:`Delete item`,size:`sm`,footer:(0,V.jsxs)(`div`,{className:`flex justify-end gap-density-2`,children:[(0,V.jsx)(`button`,{className:`px-3 py-1 text-sm`,onClick:()=>t(!1),children:`Cancel`}),(0,V.jsx)(`button`,{className:`px-3 py-1 text-sm rounded bg-red-500 text-white`,onClick:()=>t(!1),children:`Delete`})]}),children:(0,V.jsx)(`p`,{className:`text-sm`,children:`This action cannot be undone.`})})]})}},K={parameters:{viewport:{defaultViewport:`mobile1`},docs:{description:{story:`On mobile the modal becomes a borderless, shadowless page with back navigation. Its header and footer stay visible while this long form scrolls inside the body.`}}},render:()=>(0,V.jsx)(d,{open:!0,onClose:()=>{},title:`Run capture`,size:`lg`,footer:(0,V.jsxs)(`div`,{className:`flex flex-wrap justify-end gap-density-2`,children:[(0,V.jsx)(`button`,{className:`rounded-md border border-border px-3 py-1 text-sm`,children:`Cancel`}),(0,V.jsx)(`button`,{className:`rounded-md bg-primary px-3 py-1 text-sm text-primary-foreground`,children:`Run capture`})]}),children:(0,V.jsx)(`div`,{className:`grid grid-cols-1 gap-density-3 sm:grid-cols-2`,children:Array.from({length:18},(e,t)=>(0,V.jsxs)(`label`,{className:`flex min-w-0 flex-col gap-1 text-sm`,children:[(0,V.jsxs)(`span`,{className:`font-medium`,children:[`Field `,t+1]}),(0,V.jsx)(`input`,{className:`min-w-0 rounded-md border border-border px-2 py-1.5`,defaultValue:`Responsive value`})]},t))})})},q={parameters:{docs:{description:{story:"With `confirmClose` set, the close button, Escape, and backdrop all surface a discard prompt; `onClose` runs only after the user confirms. Use it to guard modals holding unsaved edits."}}},render:()=>{let[e,t]=(0,B.useState)(!1);return(0,V.jsxs)(V.Fragment,{children:[(0,V.jsx)(`button`,{className:`px-3 py-1.5 rounded-md bg-primary text-primary-foreground`,onClick:()=>t(!0),children:`Open guarded modal`}),(0,V.jsx)(d,{open:e,onClose:()=>t(!1),title:`Edit context`,size:`lg`,confirmClose:{title:`Discard this context?`,message:`The endpoints you configured haven't been saved yet.`,confirmLabel:`Discard`,cancelLabel:`Keep editing`},children:(0,V.jsx)(`p`,{className:`text-sm`,children:`Try the close button, Escape, or clicking the backdrop.`})})]})}},J={render:()=>{let[e,t]=(0,B.useState)(!1);return(0,V.jsxs)(V.Fragment,{children:[(0,V.jsx)(`button`,{className:`px-3 py-1.5 rounded-md bg-primary text-primary-foreground`,onClick:()=>t(!0),children:`Open expandable modal`}),(0,V.jsx)(d,{open:e,onClose:()=>t(!1),title:`Row detail`,size:`lg`,children:(0,V.jsx)(`p`,{className:`text-sm`,children:`Use the expand icon in the header to toggle between the configured size and fullscreen.`})})]})}},Y={renameReport:{title:`Rename report`,Form:z,recovery:{serialize:e=>({name:String(e.name)}),restore:e=>{if(e&&typeof e==`object`&&`name`in e&&typeof e.name==`string`)return{name:e.name};throw Error(`Invalid report draft`)}}}},X={parameters:{docs:{description:{story:"Mount `ModalProvider` above the route outlet. Register the hosted form once and use `useModal().openModal(formKey, initialDraft)` to open it. Spread its `modalProps` into `Modal` and keep the draft in the hosted form so inputs survive minimization.\n\nGive forms that support reload recovery a `recovery` codec. The provider saves the fields selected by `serialize` before dispatch and validates them with `restore` after reload. Use a scope tied to the app, account, and workspace.\n\nSave to see the pending card. Use the name `Taken` for a server rejection, or refresh while submitting to restore the draft with an unknown outcome."}}},render:function(){let[e,t]=(0,B.useState)(!1);return(0,V.jsx)(j,{scope:`storybook:demo:reports`,forms:Y,children:e?(0,V.jsxs)(`div`,{className:`space-y-density-2`,children:[(0,V.jsx)(`h2`,{className:`font-semibold`,children:`Report activity`}),(0,V.jsx)(a,{type:`button`,variant:`outline`,onClick:()=>t(!1),children:`Back to reports`})]}):(0,V.jsx)(ce,{onNavigate:()=>t(!0)})})}},Z={parameters:{docs:{description:{story:"Give a submission a `toast` and put a `ToastProvider` above the `ModalProvider`: the dialog becomes a toast that turns into the result. A failure reopens the dialog with its draft. Use the name `Taken` to see that."}}},render:()=>(0,V.jsx)(y,{children:(0,V.jsx)(j,{scope:`storybook:demo:toast-reports`,forms:Y,children:(0,V.jsx)(le,{})})})},Q=[`Playground`,`Default`,`WithFooter`,`MobileScrollable`,`ConfirmClose`,`Expandable`,`OptimisticSubmission`,`DialogToToast`],U.parameters={...U.parameters,docs:{...U.parameters?.docs,source:{originalSource:`{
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