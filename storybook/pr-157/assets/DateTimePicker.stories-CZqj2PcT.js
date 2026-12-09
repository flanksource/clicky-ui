import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,t as i}from"./DateTimePicker-B6qwGLiU.js";function a({value:e,...t}){let[n,r]=(0,s.useState)(e??``);return(0,c.jsxs)(`div`,{className:`max-w-xs space-y-3`,children:[(0,c.jsx)(i,{...t,value:n,onChange:r}),(0,c.jsxs)(`div`,{className:`rounded-md border border-border bg-muted/30 px-3 py-2 font-mono text-xs`,children:[`value=`,n||`empty`]})]})}function o(e){let[t,n]=(0,s.useState)(!1);return(0,c.jsxs)(`div`,{className:`max-w-xs space-y-3`,children:[(0,c.jsx)(a,{...e,readOnly:t}),(0,c.jsx)(`button`,{type:`button`,onClick:()=>n(e=>!e),children:`Toggle read-only`})]})}var s,c,l,u,d,f,p,m,h,g,_,v,y;function b(){return(b=e((()=>{s=t(),r(),c=n(),{expect:l,fireEvent:u,userEvent:d,within:f}=__STORYBOOK_MODULE_TEST__,p={title:`Components/DateTimePicker`,component:i,tags:[`autodocs`],render:e=>(0,c.jsx)(a,{...e}),parameters:{docs:{description:{component:'Text input that accepts both absolute timestamps (`2026-06-16T09:30`) and relative expressions (`now-1h`), with a calendar button that opens an inline month calendar and time input (the same popover `dateMath` uses, without the shortcuts). Controlled by string. For a unified API prefer `DateField` with `mode="datetime"`.'}}},argTypes:{value:{control:`text`,description:`Absolute (YYYY-MM-DDTHH:mm) or relative (now-1h) string.`},openButtonLabel:{control:`text`},disabled:{control:`boolean`},dateMath:{control:`boolean`,description:`Opt in to a date/time inputs plus shortcuts popover behind the calendar button and invalid-expression feedback.`},dateMathPresets:{control:`object`,description:`Expressions offered in the date-math menu.`},onChange:{control:!1},prefix:{control:!1},suffix:{control:!1}},args:{"aria-label":`Selected date and time`,value:`2026-06-16T09:30`,openButtonLabel:`Open time picker`,disabled:!1}},m={play:async({canvas:e})=>{let t=f(document.body),n=e.getByLabelText(`Selected date and time`);await d.click(e.getByRole(`button`,{name:`Open time picker`}));let r=t.getByLabelText(`Time`);await l(t.queryByRole(`group`,{name:`Date math presets`})).not.toBeInTheDocument(),await l(t.getByRole(`button`,{name:`2026-06-16`})).toHaveAttribute(`aria-pressed`,`true`),await l(r).toHaveValue(`09:30`),await d.click(t.getByRole(`button`,{name:`2026-06-02`})),await l(n).toHaveValue(`2026-06-02T09:30`),u.change(r,{target:{value:`18:45`}}),await l(n).toHaveValue(`2026-06-02T18:45`),u.change(r,{target:{value:``}}),await l(n).toHaveValue(`2026-06-02`)}},h={args:{value:`now-1h`}},g={args:{disabled:!0}},_={args:{dateMath:!0,value:`now-1h`},play:async({canvas:e})=>{let t=f(document.body);await d.click(e.getByRole(`button`,{name:`Open time picker`})),await l(t.getByTestId(`date-math-resolved`)).toBeVisible(),await d.click(t.getByRole(`button`,{name:`now-24h`})),await l(e.getByLabelText(`Selected date and time`)).toHaveValue(`now-24h`),await l(t.queryByRole(`group`,{name:`Date math presets`})).not.toBeInTheDocument()}},v={args:{dateMath:!0},render:e=>(0,c.jsx)(o,{...e}),play:async({canvas:e})=>{let t=f(document.body),n=e.getByRole(`button`,{name:`Open time picker`}),r=e.getByRole(`button`,{name:`Toggle read-only`});await d.click(n),await l(t.getByLabelText(`Time`)).toBeVisible(),u.click(r),await l(n).toBeDisabled(),await l(t.queryByRole(`dialog`,{name:`Open time picker`})).not.toBeInTheDocument(),u.click(r),await l(n).toBeEnabled(),await l(t.queryByRole(`dialog`,{name:`Open time picker`})).not.toBeInTheDocument()}},y=[`Default`,`Relative`,`Disabled`,`DateMath`,`ReadOnlyWhileOpen`],m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvas
  }) => {
    const body = within(document.body);
    const input = canvas.getByLabelText("Selected date and time");
    await userEvent.click(canvas.getByRole("button", {
      name: "Open time picker"
    }));
    const time = body.getByLabelText("Time");
    await expect(body.queryByRole("group", {
      name: "Date math presets"
    })).not.toBeInTheDocument();
    await expect(body.getByRole("button", {
      name: "2026-06-16"
    })).toHaveAttribute("aria-pressed", "true");
    await expect(time).toHaveValue("09:30");
    await userEvent.click(body.getByRole("button", {
      name: "2026-06-02"
    }));
    await expect(input).toHaveValue("2026-06-02T09:30");
    fireEvent.change(time, {
      target: {
        value: "18:45"
      }
    });
    await expect(input).toHaveValue("2026-06-02T18:45");
    fireEvent.change(time, {
      target: {
        value: ""
      }
    });
    await expect(input).toHaveValue("2026-06-02");
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    value: "now-1h"
  }
}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    disabled: true
  }
}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    dateMath: true,
    value: "now-1h"
  },
  play: async ({
    canvas
  }) => {
    const body = within(document.body);
    await userEvent.click(canvas.getByRole("button", {
      name: "Open time picker"
    }));
    await expect(body.getByTestId("date-math-resolved")).toBeVisible();
    await userEvent.click(body.getByRole("button", {
      name: "now-24h"
    }));
    await expect(canvas.getByLabelText("Selected date and time")).toHaveValue("now-24h");
    await expect(body.queryByRole("group", {
      name: "Date math presets"
    })).not.toBeInTheDocument();
  }
}`,..._.parameters?.docs?.source},description:{story:"Opt-in `dateMath`: the calendar button opens date and time inputs on the left, date-math shortcuts on the right, and the resolved instant below.",..._.parameters?.docs?.description}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    dateMath: true
  },
  render: args => <DateTimePickerLockable {...args} />,
  play: async ({
    canvas
  }) => {
    const body = within(document.body);
    const trigger = canvas.getByRole("button", {
      name: "Open time picker"
    });
    const toggle = canvas.getByRole("button", {
      name: "Toggle read-only"
    });
    await userEvent.click(trigger);
    await expect(body.getByLabelText("Time")).toBeVisible();
    // A click without pointer events simulates a host update without dismissing the popover first.
    fireEvent.click(toggle);
    await expect(trigger).toBeDisabled();
    await expect(body.queryByRole("dialog", {
      name: "Open time picker"
    })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    await expect(trigger).toBeEnabled();
    await expect(body.queryByRole("dialog", {
      name: "Open time picker"
    })).not.toBeInTheDocument();
  }
}`,...v.parameters?.docs?.source}}}})))()}b();export{_ as DateMath,m as Default,g as Disabled,v as ReadOnlyWhileOpen,h as Relative,y as __namedExportsOrder,p as default};