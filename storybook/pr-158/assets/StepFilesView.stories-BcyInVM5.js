import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{n as t,t as n}from"./StepFilesView-DwoVlWFm.js";var r,i,a,o,s,c,l,u,d,f;function p(){return(p=e((()=>{t(),r={"/out/report.html":`data:text/html;charset=utf-8,%3C!doctype%20html%3E%3Ch1%20style%3D'font-family%3Asans-serif'%3EQuarterly%20report%3C%2Fh1%3E%3Cp%20style%3D'font-family%3Asans-serif'%3ERendered%20by%20a%20facet%20step.%3C%2Fp%3E`,"/out/chart.svg":`data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D'http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%20width%3D'320'%20height%3D'120'%3E%3Crect%20width%3D'320'%20height%3D'120'%20fill%3D'%23e2e8f0'%2F%3E%3Crect%20x%3D'20'%20y%3D'50'%20width%3D'40'%20height%3D'60'%20fill%3D'%230ea5e9'%2F%3E%3Crect%20x%3D'80'%20y%3D'30'%20width%3D'40'%20height%3D'80'%20fill%3D'%230ea5e9'%2F%3E%3Crect%20x%3D'140'%20y%3D'10'%20width%3D'40'%20height%3D'100'%20fill%3D'%230ea5e9'%2F%3E%3C%2Fsvg%3E`,"/out/rows.csv":`data:text/csv;charset=utf-8,id%2Ctotal%0A1%2C10%0A2%2C20%0A`},i=e=>r[e]??(()=>{throw Error(`story has no body for ${e}`)})(),a={path:`/out/report.html`,name:`report.html`,mime:`text/html`,title:`Quarterly report`},o={path:`/out/chart.svg`,name:`chart.svg`,mime:`image/svg+xml`,title:`Revenue chart`},s={path:`/out/rows.csv`,name:`rows.csv`,mime:`text/csv`},c={title:`Data/Verification/StepFilesView`,component:n,parameters:{docs:{description:{component:"Previews the files a fixture step attached: text/html in an iframe sandboxed to scripts only (with an open link), application/pdf in an object element, image/* as an img, and a download link for every file. Props-only; the host maps a file's path to a URL through `fileUrl`."}}},args:{fileUrl:i}},l={args:{files:[a]}},u={args:{files:[o,s]}},d={args:{files:[a,o,s]}},f=[`HtmlReport`,`ImageAndDownload`,`Mixed`],l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    files: [HTML]
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    files: [IMAGE, CSV]
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    files: [HTML, IMAGE, CSV]
  }
}`,...d.parameters?.docs?.source}}}})))()}p();export{l as HtmlReport,u as ImageAndDownload,d as Mixed,f as __namedExportsOrder,c as default};