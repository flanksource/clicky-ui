import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,t as i}from"./utils-DLaO06-s.js";import{n as a,t as o}from"./SecretKeySelector-BzoQ4fPM.js";function s({initial:e,allowLiteral:t,sources:n,className:r=`w-[34rem]`}){let[a,s]=(0,c.useState)(e);return(0,l.jsxs)(`div`,{className:i(`space-y-3`,r),children:[(0,l.jsx)(o,{value:a,onChange:s,loadResources:p,loadKeyPreview:m,loadServiceAccounts:h,onePassword:g,allowLiteral:t,sources:n}),(0,l.jsxs)(`div`,{className:`break-all rounded-md border border-border bg-muted/30 px-3 py-2 font-mono text-xs`,children:[`value=`,JSON.stringify(a)]})]})}var c,l,u,d,f,p,m,h,g,_,v,y,b,x,S,C,w,T,E,D,O,k,A,j;function M(){return(M=e((()=>{c=t(),r(),a(),l=n(),u={secret:[{name:`db`,keys:[`host`,`port`,`username`,`password`]},{name:`elastic`,keys:[`url`,`apiKey`]}],configmap:[{name:`app`,keys:[`demo.web_url`,`demo.cycle_url`]}],helm:[{name:`mysql`,keys:[`auth.rootPassword`,`primary.service.port`]}]},d=[{name:`default`},{name:`readonly`},{name:`deployer`}],f={db:[{key:`host`,value:`sql-••••.com`},{key:`port`,value:`1433`},{key:`username`,value:`sa`},{key:`password`,value:`••••`}],elastic:[{key:`url`,value:`http••••:9200`},{key:`apiKey`,value:`••••`}],app:[{key:`demo.web_url`,value:`http••••/PASJava`},{key:`demo.cycle_url`,value:`http••••/Cycle`}],mysql:[{key:`auth.rootPassword`,value:`••••`},{key:`primary.service.port`,value:`3306`}]},p=e=>Promise.resolve(u[e]),m=(e,t)=>new Promise(e=>setTimeout(()=>e(f[t]??[]),200)),h=()=>Promise.resolve(d),g={loadVaults:async()=>[{id:`vault-prod`,name:`prod`}],loadItems:async()=>[{id:`item-postgres`,name:`postgres`}],loadFields:async()=>[{id:`password`,label:`password`,reference:`op://prod/postgres/password`}]},_=[`secret`,`configmap`,`helm`,`serviceaccount`,`oidc`,`onepassword`,`value`],v={title:`Components/SecretKeySelector`,component:o,parameters:{docs:{description:{component:"Picks how a credential is sourced via a searchable **Combobox** and lowers the choice into a single reference the consumer persists. Supports Kubernetes Secret / ConfigMap keys (with a mid-masked preview of each key's value), Helm release values (jsonpath key), a Service Account token (name only), a 1Password `op://vault/item/field` reference, and a static inline **Value**. The offered sources are controlled by `sources` (default Secret/ConfigMap/Value; `allowLiteral={false}` drops Value). Fetches nothing itself — the consumer supplies `loadResources` / `loadKeyPreview` / `loadServiceAccounts` getters."}}}},y={render:()=>(0,l.jsx)(s,{})},b={parameters:{docs:{description:{story:`A chosen secret shows masked previews as key labels.`}}},render:()=>(0,l.jsx)(s,{initial:{kind:`secret`,name:`db`,key:`host`}})},x={render:()=>(0,l.jsx)(s,{initial:{kind:`configmap`,name:`app`,key:``}})},S={parameters:{docs:{description:{story:"The **Value** toggle (available by default) lets the operator type a static inline string instead of referencing a Secret/ConfigMap key. The emitted value is `{kind:'value', value}`."}}},render:()=>(0,l.jsx)(s,{initial:{kind:`value`,value:`prod.example.com`}})},C={parameters:{docs:{description:{story:"Pass `allowLiteral={false}` to restrict the selector to Secret/ConfigMap references and hide the **Value** toggle."}}},render:()=>(0,l.jsx)(s,{allowLiteral:!1,initial:{kind:`secret`,name:`db`,key:`host`}})},w={parameters:{docs:{description:{story:"Pass `sources` to offer the full range: Kubernetes Secret / ConfigMap keys, Helm release values (jsonpath key), a Service Account token (name only), a 1Password `op://vault/item/field` reference, and a static Value. The source picker is a searchable **Combobox**."}}},render:()=>(0,l.jsx)(s,{sources:_,initial:{kind:`helm`,name:`mysql`,key:`auth.rootPassword`}})},T={render:()=>(0,l.jsx)(s,{sources:_,initial:{kind:`serviceaccount`,name:`deployer`}})},E={render:()=>(0,l.jsx)(s,{sources:_,initial:{kind:`onepassword`,ref:`op://prod/postgres/password`}})},D={parameters:{docs:{description:{story:"The **OIDC** source exchanges the identity a workload already has for an access token. It emits an `oidc://<identity>?target=…` reference; the client secret is chosen as a Secret name and key, never typed as a literal."}}},render:()=>(0,l.jsx)(s,{className:`w-[48rem] max-w-full`,sources:_,initial:{kind:`oidc`,ref:`oidc://serviceaccount?client_id=orders&client_secret=secret%3A%2F%2Fdb%2Fpassword&identity_audience=https%3A%2F%2Fsts.acme.dev&issuer=https%3A%2F%2Fsts.acme.dev&name=deployer&scope=read+write&target=exchange`}})},O={parameters:{docs:{description:{story:`Missing and mutually exclusive fields are flagged as the backend would reject them.`}}},render:()=>(0,l.jsx)(s,{className:`w-[48rem] max-w-full`,sources:_,initial:{kind:`oidc`,ref:`oidc://azure?target=gcp`}})},k={parameters:{docs:{description:{story:`A reference that cannot be read is kept as text, with the reason, until it is corrected.`}}},render:()=>(0,l.jsx)(s,{className:`w-[48rem] max-w-full`,sources:_,initial:{kind:`oidc`,ref:`oidc://substrate?target=gcp`}})},A={parameters:{docs:{description:{story:`Every field shrinks to fit its content while remaining bounded by the selector container. The source combobox collapses to an icon menu below 28rem.`}}},render:()=>(0,l.jsxs)(`div`,{className:`space-y-8`,children:[(0,l.jsxs)(`section`,{className:`space-y-2`,children:[(0,l.jsx)(`p`,{className:`text-sm font-medium`,children:`Wide reference — 34rem`}),(0,l.jsx)(`div`,{className:`w-[34rem] max-w-full`,"data-testid":`wide-reference`,children:(0,l.jsx)(s,{className:`w-full`,initial:{kind:`secret`,name:`db`,key:`password`}})})]}),(0,l.jsxs)(`section`,{className:`space-y-2`,children:[(0,l.jsx)(`p`,{className:`text-sm font-medium`,children:`Compact reference — 22rem`}),(0,l.jsx)(`div`,{className:`w-[22rem] max-w-full`,"data-testid":`compact-reference`,children:(0,l.jsx)(s,{className:`w-full`,initial:{kind:`secret`,name:`db`,key:`password`}})})]}),(0,l.jsxs)(`section`,{className:`space-y-2`,children:[(0,l.jsx)(`p`,{className:`text-sm font-medium`,children:`Compact literal — 22rem`}),(0,l.jsx)(`div`,{className:`w-[22rem] max-w-full`,"data-testid":`compact-literal`,children:(0,l.jsx)(s,{className:`w-full`,initial:{kind:`value`,value:`TENANT_X_SERVICE_QA`}})})]})]})},j=[`Empty`,`WithPreview`,`ConfigMap`,`WithLiteralValue`,`ReferenceOnly`,`AllSources`,`ServiceAccount`,`OnePassword`,`OidcTokenExchange`,`OidcIncomplete`,`OidcUnreadable`,`ResponsiveWidths`],y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  render: () => <Playground />
}`,...y.parameters?.docs?.source}}},b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "A chosen secret shows masked previews as key labels."
      }
    }
  },
  render: () => <Playground initial={{
    kind: "secret",
    name: "db",
    key: "host"
  }} />
}`,...b.parameters?.docs?.source}}},x.parameters={...x.parameters,docs:{...x.parameters?.docs,source:{originalSource:`{
  render: () => <Playground initial={{
    kind: "configmap",
    name: "app",
    key: ""
  }} />
}`,...x.parameters?.docs?.source}}},S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "The **Value** toggle (available by default) lets the operator type a static inline string instead of referencing a Secret/ConfigMap key. The emitted value is \`{kind:'value', value}\`."
      }
    }
  },
  render: () => <Playground initial={{
    kind: "value",
    value: "prod.example.com"
  }} />
}`,...S.parameters?.docs?.source}}},C.parameters={...C.parameters,docs:{...C.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "Pass \`allowLiteral={false}\` to restrict the selector to Secret/ConfigMap references and hide the **Value** toggle."
      }
    }
  },
  render: () => <Playground allowLiteral={false} initial={{
    kind: "secret",
    name: "db",
    key: "host"
  }} />
}`,...C.parameters?.docs?.source}}},w.parameters={...w.parameters,docs:{...w.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "Pass \`sources\` to offer the full range: Kubernetes Secret / ConfigMap keys, Helm release values (jsonpath key), a Service Account token (name only), a 1Password \`op://vault/item/field\` reference, and a static Value. The source picker is a searchable **Combobox**."
      }
    }
  },
  render: () => <Playground sources={ALL_SOURCES} initial={{
    kind: "helm",
    name: "mysql",
    key: "auth.rootPassword"
  }} />
}`,...w.parameters?.docs?.source}}},T.parameters={...T.parameters,docs:{...T.parameters?.docs,source:{originalSource:`{
  render: () => <Playground sources={ALL_SOURCES} initial={{
    kind: "serviceaccount",
    name: "deployer"
  }} />
}`,...T.parameters?.docs?.source}}},E.parameters={...E.parameters,docs:{...E.parameters?.docs,source:{originalSource:`{
  render: () => <Playground sources={ALL_SOURCES} initial={{
    kind: "onepassword",
    ref: "op://prod/postgres/password"
  }} />
}`,...E.parameters?.docs?.source}}},D.parameters={...D.parameters,docs:{...D.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "The **OIDC** source exchanges the identity a workload already has for an access token. It emits an \`oidc://<identity>?target=…\` reference; the client secret is chosen as a Secret name and key, never typed as a literal."
      }
    }
  },
  render: () => <Playground className="w-[48rem] max-w-full" sources={ALL_SOURCES} initial={{
    kind: "oidc",
    ref: "oidc://serviceaccount?client_id=orders&client_secret=secret%3A%2F%2Fdb%2Fpassword&identity_audience=https%3A%2F%2Fsts.acme.dev&issuer=https%3A%2F%2Fsts.acme.dev&name=deployer&scope=read+write&target=exchange"
  }} />
}`,...D.parameters?.docs?.source}}},O.parameters={...O.parameters,docs:{...O.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "Missing and mutually exclusive fields are flagged as the backend would reject them."
      }
    }
  },
  render: () => <Playground className="w-[48rem] max-w-full" sources={ALL_SOURCES} initial={{
    kind: "oidc",
    ref: "oidc://azure?target=gcp"
  }} />
}`,...O.parameters?.docs?.source}}},k.parameters={...k.parameters,docs:{...k.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "A reference that cannot be read is kept as text, with the reason, until it is corrected."
      }
    }
  },
  render: () => <Playground className="w-[48rem] max-w-full" sources={ALL_SOURCES} initial={{
    kind: "oidc",
    ref: "oidc://substrate?target=gcp"
  }} />
}`,...k.parameters?.docs?.source}}},A.parameters={...A.parameters,docs:{...A.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "Every field shrinks to fit its content while remaining bounded by the selector container. The source combobox collapses to an icon menu below 28rem."
      }
    }
  },
  render: () => <div className="space-y-8">
      <section className="space-y-2">
        <p className="text-sm font-medium">Wide reference — 34rem</p>
        <div className="w-[34rem] max-w-full" data-testid="wide-reference">
          <Playground className="w-full" initial={{
          kind: "secret",
          name: "db",
          key: "password"
        }} />
        </div>
      </section>
      <section className="space-y-2">
        <p className="text-sm font-medium">Compact reference — 22rem</p>
        <div className="w-[22rem] max-w-full" data-testid="compact-reference">
          <Playground className="w-full" initial={{
          kind: "secret",
          name: "db",
          key: "password"
        }} />
        </div>
      </section>
      <section className="space-y-2">
        <p className="text-sm font-medium">Compact literal — 22rem</p>
        <div className="w-[22rem] max-w-full" data-testid="compact-literal">
          <Playground className="w-full" initial={{
          kind: "value",
          value: "TENANT_X_SERVICE_QA"
        }} />
        </div>
      </section>
    </div>
}`,...A.parameters?.docs?.source}}}})))()}M();export{w as AllSources,x as ConfigMap,y as Empty,O as OidcIncomplete,D as OidcTokenExchange,k as OidcUnreadable,E as OnePassword,C as ReferenceOnly,A as ResponsiveWidths,T as ServiceAccount,S as WithLiteralValue,b as WithPreview,j as __namedExportsOrder,v as default};