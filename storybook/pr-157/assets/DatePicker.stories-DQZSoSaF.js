import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,t as i}from"./DatePicker-C0n-M2NB.js";function a({value:e,...t}){let[n,r]=(0,o.useState)(e??``);return(0,s.jsxs)(`div`,{className:`max-w-xs space-y-3`,children:[(0,s.jsx)(i,{...t,value:n,onChange:r}),(0,s.jsxs)(`div`,{className:`rounded-md border border-border bg-muted/30 px-3 py-2 font-mono text-xs`,children:[`value=`,n||`empty`]})]})}var o,s,c,l,u,d,f,p,m,h,g,_,v,y;function b(){return(b=e((()=>{o=t(),r(),s=n(),{expect:c,fireEvent:l,userEvent:u,within:d}=__STORYBOOK_MODULE_TEST__,f={title:`Components/DatePicker`,component:i,tags:[`autodocs`],render:e=>(0,s.jsx)(a,{...e}),parameters:{docs:{description:{component:'Native `<input type="date">` with a hidden default indicator and a calendar button that opens an inline month calendar (the same one `dateMath` uses, without the shortcuts). Controlled via an ISO `YYYY-MM-DD` string. For a unified date/datetime API prefer `DateField`.'}}},argTypes:{value:{control:`text`,description:`Controlled ISO date string (YYYY-MM-DD).`},openButtonLabel:{control:`text`,description:`Accessible label for the calendar button.`},disabled:{control:`boolean`},dateMath:{control:`boolean`,description:"Opt in to relative expressions (`now-7d`, `now/M`) and a date input plus shortcuts popover behind the calendar button."},dateMathPresets:{control:`object`,description:`Expressions offered in the date-math menu.`},onChange:{control:!1}},args:{"aria-label":`Selected date`,value:`2026-06-16`,openButtonLabel:`Open date picker`,disabled:!1}},p={play:async({canvas:e})=>{let t=d(document.body);await u.click(e.getByRole(`button`,{name:`Open date picker`})),await c(t.getByRole(`button`,{name:`2026-06-16`})).toHaveAttribute(`aria-pressed`,`true`),await c(t.queryByRole(`group`,{name:`Date math presets`})).not.toBeInTheDocument(),await c(t.queryByLabelText(`Time`)).not.toBeInTheDocument(),await u.click(t.getByRole(`button`,{name:`Next month`})),await c(t.getByText(`July 2026`)).toBeVisible(),await u.click(t.getByRole(`button`,{name:`2026-07-15`})),await c(e.getByLabelText(`Selected date`)).toHaveValue(`2026-07-15`),await c(t.queryByRole(`dialog`,{name:`Open date picker`})).not.toBeInTheDocument()}},m={args:{value:``}},h={args:{disabled:!0}},g={args:{dateMath:!0,value:`now-7d`},play:async({canvas:e})=>{let t=d(document.body),n=e.getByLabelText(`Selected date`);await u.click(e.getByRole(`button`,{name:`Open date picker`}));let r=d(t.getByRole(`dialog`,{name:`Open date picker`}));await c(r.queryByRole(`button`,{pressed:!0,name:/^\d{4}-/})).not.toBeInTheDocument(),await c(r.getByTestId(`date-math-resolved`)).toHaveTextContent(/^= \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/),await u.click(r.getByRole(`button`,{name:`now-30d`})),await c(n).toHaveValue(`now-30d`),await c(t.queryByRole(`group`,{name:`Date math presets`})).not.toBeInTheDocument(),l.change(n,{target:{value:`now+999999999d`}}),await u.click(e.getByRole(`button`,{name:`Open date picker`})),await c(n).toHaveAttribute(`aria-invalid`,`true`),await c(t.getByText(/Not a date or date-math expression/)).toBeVisible()}},_={args:{dateMath:!0,dateMathPresets:[`now-3d`]},play:async({canvas:e})=>{await u.click(e.getByRole(`button`,{name:`Open date picker`}));let t=d(d(document.body).getByRole(`group`,{name:`Date math presets`}));await c(t.getAllByRole(`button`).map(e=>e.textContent)).toEqual([`now-3d`])}},v={args:{value:`2026-04-21`,min:`2026-04-10`,max:`2026-04-30`},play:async({canvas:e})=>{let t=d(document.body),n=e.getByRole(`button`,{name:`Open date picker`}),r=e.getByLabelText(`Selected date`);await u.click(n);let i=t.getByRole(`button`,{name:`2026-04-09`}),a=t.getByRole(`button`,{name:`2026-05-01`});await c(i).toBeDisabled(),await c(a).toBeDisabled(),await u.click(i),await u.click(a),await c(r).toHaveValue(`2026-04-21`),await u.click(t.getByRole(`button`,{name:`2026-04-10`})),await c(r).toHaveValue(`2026-04-10`),await u.click(n),await u.click(t.getByRole(`button`,{name:`2026-04-30`})),await c(r).toHaveValue(`2026-04-30`)}},y=[`Default`,`Empty`,`Disabled`,`DateMath`,`CustomPresets`,`Bounded`],p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvas
  }) => {
    const body = within(document.body);
    await userEvent.click(canvas.getByRole("button", {
      name: "Open date picker"
    }));
    await expect(body.getByRole("button", {
      name: "2026-06-16"
    })).toHaveAttribute("aria-pressed", "true");
    await expect(body.queryByRole("group", {
      name: "Date math presets"
    })).not.toBeInTheDocument();
    await expect(body.queryByLabelText("Time")).not.toBeInTheDocument();
    await userEvent.click(body.getByRole("button", {
      name: "Next month"
    }));
    await expect(body.getByText("July 2026")).toBeVisible();
    await userEvent.click(body.getByRole("button", {
      name: "2026-07-15"
    }));
    await expect(canvas.getByLabelText("Selected date")).toHaveValue("2026-07-15");
    await expect(body.queryByRole("dialog", {
      name: "Open date picker"
    })).not.toBeInTheDocument();
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    value: ""
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    disabled: true
  }
}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    dateMath: true,
    value: "now-7d"
  },
  play: async ({
    canvas
  }) => {
    const body = within(document.body);
    const input = canvas.getByLabelText("Selected date");
    await userEvent.click(canvas.getByRole("button", {
      name: "Open date picker"
    }));
    const menu = within(body.getByRole("dialog", {
      name: "Open date picker"
    }));
    await expect(menu.queryByRole("button", {
      pressed: true,
      name: /^\\d{4}-/
    })).not.toBeInTheDocument();
    await expect(menu.getByTestId("date-math-resolved")).toHaveTextContent(/^= \\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$/);
    await userEvent.click(menu.getByRole("button", {
      name: "now-30d"
    }));
    await expect(input).toHaveValue("now-30d");
    await expect(body.queryByRole("group", {
      name: "Date math presets"
    })).not.toBeInTheDocument();
    fireEvent.change(input, {
      target: {
        value: "now+999999999d"
      }
    });
    await userEvent.click(canvas.getByRole("button", {
      name: "Open date picker"
    }));
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(body.getByText(/Not a date or date-math expression/)).toBeVisible();
  }
}`,...g.parameters?.docs?.source},description:{story:"Opt-in `dateMath`: type `now-7d` or `now/M`, or open the calendar button: a date input on the left, date-math shortcuts on the right, and the resolved instant below.",...g.parameters?.docs?.description}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    dateMath: true,
    dateMathPresets: ["now-3d"]
  },
  play: async ({
    canvas
  }) => {
    await userEvent.click(canvas.getByRole("button", {
      name: "Open date picker"
    }));
    const presets = within(within(document.body).getByRole("group", {
      name: "Date math presets"
    }));
    await expect(presets.getAllByRole("button").map(button => button.textContent)).toEqual(["now-3d"]);
  }
}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    value: "2026-04-21",
    min: "2026-04-10",
    max: "2026-04-30"
  },
  play: async ({
    canvas
  }) => {
    const body = within(document.body);
    const trigger = canvas.getByRole("button", {
      name: "Open date picker"
    });
    const input = canvas.getByLabelText("Selected date");
    await userEvent.click(trigger);
    const beforeMin = body.getByRole("button", {
      name: "2026-04-09"
    });
    const afterMax = body.getByRole("button", {
      name: "2026-05-01"
    });
    await expect(beforeMin).toBeDisabled();
    await expect(afterMax).toBeDisabled();
    await userEvent.click(beforeMin);
    await userEvent.click(afterMax);
    await expect(input).toHaveValue("2026-04-21");
    await userEvent.click(body.getByRole("button", {
      name: "2026-04-10"
    }));
    await expect(input).toHaveValue("2026-04-10");
    await userEvent.click(trigger);
    await userEvent.click(body.getByRole("button", {
      name: "2026-04-30"
    }));
    await expect(input).toHaveValue("2026-04-30");
  }
}`,...v.parameters?.docs?.source}}}})))()}b();export{v as Bounded,_ as CustomPresets,g as DateMath,p as Default,h as Disabled,m as Empty,y as __namedExportsOrder,f as default};