import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./jsx-runtime-DKU1u6-r.js";import{n,r}from"./ConnectionSignIn-CipXMzGY.js";var i,a,o,s,c,l,u,d;function f(){return(f=e((()=>{r(),i=t(),a={title:`Connections/ConnectionSignIn`,component:n,args:{view:{state:`signed_in`,user:`ada@example.com`},onSignIn:()=>{},onCheck:()=>{},onCancel:()=>{}},decorators:[e=>(0,i.jsx)(`div`,{className:`max-w-md`,children:(0,i.jsx)(e,{})})],parameters:{docs:{description:{component:"The login a picked connection uses, shown under the picker of a `format: connection` field whose form has a `connectionApiBase`. A connection that uses no login shows nothing. The sign-in page opens in another tab, and the field follows it until it is finished."}}}},o={},s={args:{view:{state:`required`,message:`Your login has expired or was revoked`,command:`faro auth login --server https://beta.example.com/api`}}},c={args:{view:{state:`pending`,url:`https://beta.example.com/authorize`}}},l={args:{view:{state:`failed`,message:`login timed out`}}},u={args:{view:{state:`unknown`,message:`dial tcp: no route to host`}}},d=[`SignedIn`,`Required`,`Pending`,`Failed`,`Unknown`],o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{}`,...o.parameters?.docs?.source}}},s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  args: {
    view: {
      state: "required",
      message: "Your login has expired or was revoked",
      command: "faro auth login --server https://beta.example.com/api"
    }
  }
}`,...s.parameters?.docs?.source}}},c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: {
    view: {
      state: "pending",
      url: "https://beta.example.com/authorize"
    }
  }
}`,...c.parameters?.docs?.source}}},l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    view: {
      state: "failed",
      message: "login timed out"
    }
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    view: {
      state: "unknown",
      message: "dial tcp: no route to host"
    }
  }
}`,...u.parameters?.docs?.source}}}})))()}f();export{l as Failed,c as Pending,s as Required,o as SignedIn,u as Unknown,d as __namedExportsOrder,a as default};