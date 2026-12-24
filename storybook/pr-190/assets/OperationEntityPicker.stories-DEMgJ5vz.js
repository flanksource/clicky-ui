import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,r as i}from"./QueryClientProvider-b6YDq6fV.js";import{n as a,t as o}from"./queryClient-lXfmqi15.js";import{n as s,t as c}from"./button-CLtlb14M.js";import{a as l,n as u}from"./rowNavigation-CgbMSuSn.js";import{i as d,n as f,r as p,t as m}from"./operationEntityPicker.fixtures-CnxuGFQ4.js";function h({mode:e,lockedValues:t}){let n=(0,g.useMemo)(()=>f(),[]),i=(0,g.useMemo)(()=>new o,[]),[a,s]=(0,g.useState)(!1),[l,d]=(0,g.useState)({ids:[],labels:[]});return(0,_.jsxs)(r,{client:i,children:[(0,_.jsxs)(`div`,{className:`flex max-w-md items-center gap-2`,children:[(0,_.jsx)(`input`,{readOnly:!0,"aria-label":`Scheme`,className:`h-8 flex-1 rounded-md border border-border bg-background px-2 text-sm`,value:l.labels.join(`, `),placeholder:`No scheme chosen`}),(0,_.jsx)(c,{type:`button`,variant:`outline`,size:`sm`,onClick:()=>s(!0),children:`Browse…`})]}),(0,_.jsx)(p,{open:a,onClose:()=>s(!1),title:`Choose a scheme`,client:n,surfaceKey:`schemes`,mode:e,selected:l.ids,...t?{lockedValues:t}:{},onSelect:(e,t)=>d({ids:e,labels:t.map(e=>`${u(e.cells.customer_number)} · ${u(e.cells.company)}`)})})]})}var g,_,v,y,b,x,S,C,w;function T(){return(T=e((()=>{g=t(),a(),i(),s(),d(),m(),l(),_=n(),{expect:v,userEvent:y,within:b}=__STORYBOOK_MODULE_TEST__,x={title:`Clicky-RPC/OperationEntityPicker`,component:h,parameters:{layout:`padded`},args:{mode:`single`}},S={args:{mode:`single`,lockedValues:{product:`gl-guid`}},play:async({canvasElement:e,step:t})=>{let n=b(e),r=b(document.body);await t(`open the picker scoped to a product`,async()=>{await y.click(n.getByRole(`button`,{name:`Browse…`}));let e=await r.findByRole(`dialog`,{name:`Choose a scheme`});await v(await b(e).findByText(`Scoped to: Product = Group Life`)).toBeInTheDocument(),await v(b(e).getByRole(`button`,{name:`Select`})).toBeDisabled()}),await t(`check a row and select it`,async()=>{await y.click(await r.findByText(`Example Retail`)),await y.click(r.getByRole(`button`,{name:`Select`})),await v(n.getByRole(`textbox`,{name:`Scheme`})).toHaveValue(`G0000012 · Example Retail`)})}},C={args:{mode:`multi`}},w=[`SingleScoped`,`Multi`],S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  args: {
    mode: "single",
    lockedValues: {
      product: "gl-guid"
    }
  },
  play: async ({
    canvasElement,
    step
  }) => {
    const canvas = within(canvasElement);
    const body = within(document.body);
    await step("open the picker scoped to a product", async () => {
      await userEvent.click(canvas.getByRole("button", {
        name: "Browse…"
      }));
      const dialog = await body.findByRole("dialog", {
        name: "Choose a scheme"
      });
      await expect(await within(dialog).findByText("Scoped to: Product = Group Life")).toBeInTheDocument();
      await expect(within(dialog).getByRole("button", {
        name: "Select"
      })).toBeDisabled();
    });
    await step("check a row and select it", async () => {
      await userEvent.click(await body.findByText("Example Retail"));
      await userEvent.click(body.getByRole("button", {
        name: "Select"
      }));
      await expect(canvas.getByRole("textbox", {
        name: "Scheme"
      })).toHaveValue("G0000012 · Example Retail");
    });
  }
}`,...S.parameters?.docs?.source}}},C.parameters={...C.parameters,docs:{...C.parameters?.docs,source:{originalSource:`{
  args: {
    mode: "multi"
  }
}`,...C.parameters?.docs?.source}}}})))()}T();export{C as Multi,S as SingleScoped,w as __namedExportsOrder,x as default};