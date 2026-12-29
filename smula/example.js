'use strict';
const byId=id=>document.getElementById(id);
const locations=JSON.parse(document.body.dataset.places);
const prompt=byId('text');
const label=byId('name');
const kind=byId('kind');
const live=byId('notice');
let index=0;
function swap(){
    const previous=locations[index][0];
    index=(index+1)%locations.length;
    const [next,cuisine]=locations[index];
    label.textContent=next;
    kind.textContent=cuisine;
    prompt.textContent=prompt.textContent.replace('A. '+previous+', Stockholm','A. '+next+', Stockholm');
    live.textContent='';
    byId('new').classList.remove('flip');
    void byId('new').offsetWidth;
    byId('new').classList.add('flip');
}
async function copyText(){
    if(navigator.clipboard&&navigator.clipboard.writeText){
        try {
            await navigator.clipboard.writeText(prompt.textContent);
            live.textContent=live.dataset.copied;
            return;
        }catch{}
    }
    const selection=window.getSelection();
    const range=document.createRange();
    range.selectNodeContents(prompt);
    selection.removeAllRanges();
    selection.addRange(range);
    live.textContent=live.dataset.manual;
}
byId('swap').addEventListener('click',swap);
byId('clip').addEventListener('click',copyText);
byId('swap').hidden=false;
byId('clip').hidden=false;

// An example dish. This choice lasts only while this page is open.
const memory = document.querySelector('.remember');
if (memory) {
    const button = memory.querySelector('button');
    const status = memory.querySelector('[role=status]');
    button.addEventListener('click', () => {
        const picked = button.getAttribute('aria-pressed') !== 'true';
        button.setAttribute('aria-pressed', String(picked));
        status.textContent = picked ? status.dataset.marked : status.dataset.plain;
        status.classList.remove('flip');
        void status.offsetWidth;
        status.classList.add('flip');
    });
    memory.hidden = false;
}
