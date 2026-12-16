import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{a as n,u as r}from"./use-theme-CmQzUoLH.js";import{t as i}from"./jsx-runtime-DKU1u6-r.js";import{d as a,u as o}from"./iframe-ZSsC-JZ9.js";import{n as s,t as c}from"./button-IzNq_GQa.js";import{i as l,n as u,r as d,t as f}from"./DataTable-Ce-7mltu.js";function p(){let[e,t]=(0,h.useState)({}),n=Object.values(e).flat(),[r,i]=(0,h.useState)([]);return(0,g.jsxs)(`div`,{className:`flex flex-col gap-density-4`,children:[(0,g.jsx)(`div`,{className:`flex min-h-9 items-center`,children:n.length>0?(0,g.jsx)(d,{actions:[{id:`approve`,label:`Approve`,primary:!0,onSelect:e=>i(e.selectedRowIds)}],context:{selectedRowIds:n,selectedRows:[],clearSelection:()=>t({})}}):(0,g.jsx)(`span`,{className:`text-sm text-muted-foreground`,children:`Nothing selected`})}),Object.entries(D).map(([n,r])=>(0,g.jsxs)(`section`,{"aria-label":n,className:`flex flex-col gap-density-1`,children:[(0,g.jsx)(`h3`,{className:`text-sm font-medium`,children:n}),(0,g.jsx)(f,{data:r,columns:[{key:`account`,label:`Account`,grow:!0},S(`balance`,`Balance`)],getRowId:e=>e.id,selectionBar:!1,rowSelection:{selectedRowIds:e[n]??[],onSelectionChange:e=>t(t=>({...t,[n]:e}))}})]},n)),(0,g.jsx)(`p`,{className:`text-sm text-muted-foreground`,children:r.length?`Approved ${r.join(`, `)}`:`No approvals yet.`})]})}function m(){let{resolvedTheme:e,setTheme:t}=r();return(0,g.jsxs)(c,{variant:`outline`,size:`sm`,onClick:()=>t(e===`dark`?`light`:`dark`),children:[`Toggle theme (`,e,`)`]})}var h,g,_,v,y,b,x,S,C,w,T,E,D,O,k,A;function j(){return(j=e((()=>{h=t(),a(),n(),s(),u(),l(),g=i(),{expect:_,userEvent:v,within:y}=__STORYBOOK_MODULE_TEST__,b=[{id:`l1`,account:`Cash at bank`,currency:`USD`,debit:12500,credit:null,balance:12500},{id:`l2`,account:`Accounts payable`,currency:`USD`,debit:null,credit:4300.5,balance:-4300.5},{id:`l3`,account:`Prepaid expenses`,currency:`USD`,debit:800,credit:null,balance:`800.00`},{id:`l4`,account:`Unreconciled`,currency:`USD`,debit:null,credit:null,balance:null}],x=(e,t)=>new Intl.NumberFormat(`en-US`,{style:`currency`,currency:t??`USD`}).format(e),S=(e,t,n=`minus`)=>({key:e,label:t,kind:`amount`,sortable:!0,amount:{format:x,sign:n,currency:e=>e.currency}}),C=(e,t)=>e.reduce((e,n)=>e+(n[t]??0),0),w={title:`Data/DataTable Accounting`,parameters:{layout:`padded`,docs:{description:{component:'Accounting primitives for DataTable: `kind: "amount"` columns, a column-aligned `summaryRow`, `selectionBar={false}` with one shared `SelectionActionBar`, and a theme that follows `<ThemeProvider>`.'}}}},T={render:()=>(0,g.jsx)(f,{data:b,columns:[{key:`account`,label:`Account`,grow:!0},S(`debit`,`Debit`),S(`credit`,`Credit`),S(`balance`,`Balance`,`parentheses`)]}),parameters:{docs:{description:{story:"Right-aligned, tabular-nums, never wrapped; negatives use the `negative` token and the column's sign convention; `null` shows the placeholder."}}},play:async({canvasElement:e})=>{let t=y(e);await _(t.getByText(`($4,300.50)`)).toBeVisible();let n=y(t.getByText(`Prepaid expenses`).closest(`tr`));await _(n.getAllByText(`$800.00`)).toHaveLength(2)}},E={render:()=>(0,g.jsx)(f,{data:b,columns:[{key:`account`,label:`Account`,grow:!0},S(`debit`,`Debit`),S(`credit`,`Credit`)],footer:`4 journal lines`,summaryRow:{label:`Total`,cells:{debit:({rows:e})=>x(C(e,`debit`),`USD`),credit:({rows:e})=>x(C(e,`credit`),`USD`)}}}),parameters:{docs:{description:{story:"`summaryRow` renders cells under their columns, unlike the free-form `footer` strip beneath the table. Cell functions receive the filtered rows."}}},play:async({canvasElement:e})=>{let t=y(y(e).getByTestId(`data-table-summary-row`));await _(t.getByText(`Total`)).toBeVisible(),await _(t.getByText(`$13,300.00`)).toBeVisible(),await _(t.getByText(`$4,300.50`)).toBeVisible()}},D={Pending:b.slice(0,2),Approved:b.slice(2)},O={render:()=>(0,g.jsx)(p,{}),parameters:{docs:{description:{story:"`selectionBar={false}` stops each table from rendering its own bulk bar, so the host mounts one `SelectionActionBar` over the combined selection of several tables."}}},play:async({canvasElement:e})=>{let t=y(e);await v.click(t.getByRole(`checkbox`,{name:`Select row l1`})),await v.click(t.getByRole(`checkbox`,{name:`Select row l3`})),await _(t.getAllByTestId(`data-table-selection-count`)).toHaveLength(1),await _(t.getByText(`2 selected`)).toBeVisible(),await v.click(t.getByRole(`button`,{name:`Approve`})),await _(t.getByText(`Approved l1, l3`)).toBeVisible()}},k={render:()=>(0,g.jsx)(o,{defaultTheme:`light`,children:(0,g.jsxs)(`div`,{className:`flex flex-col gap-density-3`,children:[(0,g.jsx)(m,{}),(0,g.jsx)(f,{data:b,columns:[{key:`account`,label:`Account`,grow:!0},S(`balance`,`Balance`)]})]})}),parameters:{docs:{description:{story:"With no `theme` prop the table follows the enclosing ThemeProvider, so toggling the app theme re-themes it."}}},play:async({canvasElement:e})=>{let t=y(e),n=()=>t.getByRole(`table`).closest(`[data-theme]`);await _(n()).toHaveAttribute(`data-theme`,`light`),await v.click(t.getByRole(`button`,{name:/Toggle theme/})),await _(n()).toHaveAttribute(`data-theme`,`dark`)}},A=[`AmountColumns`,`SummaryRow`,`SharedSelectionBar`,`ThemeFollowsProvider`],T.parameters={...T.parameters,docs:{...T.parameters?.docs,source:{originalSource:`{
  render: () => <DataTable<Line> data={lines} columns={[{
    key: "account",
    label: "Account",
    grow: true
  }, amountColumn("debit", "Debit"), amountColumn("credit", "Credit"), amountColumn("balance", "Balance", "parentheses")]} />,
  parameters: {
    docs: {
      description: {
        story: "Right-aligned, tabular-nums, never wrapped; negatives use the \`negative\` token and the column's sign convention; \`null\` shows the placeholder."
      }
    }
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("($4,300.50)")).toBeVisible();
    const prepaid = within(canvas.getByText("Prepaid expenses").closest("tr")!);
    await expect(prepaid.getAllByText("$800.00")).toHaveLength(2);
  }
}`,...T.parameters?.docs?.source}}},E.parameters={...E.parameters,docs:{...E.parameters?.docs,source:{originalSource:`{
  render: () => <DataTable<Line> data={lines} columns={[{
    key: "account",
    label: "Account",
    grow: true
  }, amountColumn("debit", "Debit"), amountColumn("credit", "Credit")]} footer="4 journal lines" summaryRow={{
    label: "Total",
    cells: {
      debit: ({
        rows
      }) => formatMoney(sumOf(rows, "debit"), "USD"),
      credit: ({
        rows
      }) => formatMoney(sumOf(rows, "credit"), "USD")
    }
  }} />,
  parameters: {
    docs: {
      description: {
        story: "\`summaryRow\` renders cells under their columns, unlike the free-form \`footer\` strip beneath the table. Cell functions receive the filtered rows."
      }
    }
  },
  play: async ({
    canvasElement
  }) => {
    const summary = within(within(canvasElement).getByTestId("data-table-summary-row"));
    await expect(summary.getByText("Total")).toBeVisible();
    await expect(summary.getByText("$13,300.00")).toBeVisible();
    await expect(summary.getByText("$4,300.50")).toBeVisible();
  }
}`,...E.parameters?.docs?.source}}},O.parameters={...O.parameters,docs:{...O.parameters?.docs,source:{originalSource:`{
  render: () => <SharedSelectionBarShowcase />,
  parameters: {
    docs: {
      description: {
        story: "\`selectionBar={false}\` stops each table from rendering its own bulk bar, so the host mounts one \`SelectionActionBar\` over the combined selection of several tables."
      }
    }
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("checkbox", {
      name: "Select row l1"
    }));
    await userEvent.click(canvas.getByRole("checkbox", {
      name: "Select row l3"
    }));
    await expect(canvas.getAllByTestId("data-table-selection-count")).toHaveLength(1);
    await expect(canvas.getByText("2 selected")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", {
      name: "Approve"
    }));
    await expect(canvas.getByText("Approved l1, l3")).toBeVisible();
  }
}`,...O.parameters?.docs?.source}}},k.parameters={...k.parameters,docs:{...k.parameters?.docs,source:{originalSource:`{
  render: () => <ThemeProvider defaultTheme="light">
      <div className="flex flex-col gap-density-3">
        <ThemeToggle />
        <DataTable<Line> data={lines} columns={[{
        key: "account",
        label: "Account",
        grow: true
      }, amountColumn("balance", "Balance")]} />
      </div>
    </ThemeProvider>,
  parameters: {
    docs: {
      description: {
        story: "With no \`theme\` prop the table follows the enclosing ThemeProvider, so toggling the app theme re-themes it."
      }
    }
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    const root = () => canvas.getByRole("table").closest("[data-theme]");
    await expect(root()).toHaveAttribute("data-theme", "light");
    await userEvent.click(canvas.getByRole("button", {
      name: /Toggle theme/
    }));
    await expect(root()).toHaveAttribute("data-theme", "dark");
  }
}`,...k.parameters?.docs?.source}}}})))()}j();export{T as AmountColumns,O as SharedSelectionBar,E as SummaryRow,k as ThemeFollowsProvider,A as __namedExportsOrder,w as default};