// Phep do bo cuc cua che do "AI dao dien", chay trong trang (?moPhong). Dung chung: kiem_dao_dien*.mjs
/** Nhip bang khoi: cac bo cuc cua tung phong cach x 2 thu tu */
export const doKhoi = (co, kieu) => `(async()=>{const A=window.__cdAI;let S=A.st;if(!S)return null;const L=document.querySelector('.cd-lop[data-che-do="ai"]'),K=${kieu ? JSON.stringify(kieu) : 'SenseiDaoDien.KIEU.map(x=>x.id)'},ra=[];let n=0,nho=99;
    const lop=L.getBoundingClientRect(),goc=L.dataset.kieu;
    for(const k of K){L.dataset.kieu=k;A.dung('hai_cot');await document.fonts.ready;
      for(const b0 of SenseiDaoDien.KIEU.find(x=>x.id===k).boCuc)for(const nguoc of [0,1]){if(!A.st)continue;S=A.st;const id=[...S.khoi.keys()].filter(x=>x!=='ghi_them'&&!/_bai$/.test(x)),b=b0+(nguoc?'~':'');A.dung(b0,nguoc?[id[0],...id.slice(1).reverse()]:id);n++;if(L.querySelectorAll('.ai-khoi:not(.is-roi)').length!==S.hien.length)ra.push('khoi sot '+k+'/'+b+'/x');const m=A.meo(),R=S.hien.map(x=>[x.id,x.el.getBoundingClientRect(),x]);
        for(const [id,r,x] of R){const bx=k+'/'+b+'/'+id;
          if(r.left<lop.left-1||r.top<lop.top-1||r.right>lop.right+1||r.bottom>lop.bottom+1)ra.push('tran khung '+bx);
          if(r.width<(x.loai==='anh'?60:8)||r.height<18)ra.push('o qua nho '+bx+' '+Math.round(r.width)+'x'+Math.round(r.height));
          if(m&&r.left-lop.left+r.width>m.x+1&&r.top-lop.top+r.height>m.y+1)ra.push('de meo '+bx);
          if(x.loai!=='anh'&&!x.coNet){const c=x.el.firstElementChild,q=c.getBoundingClientRect(),f=parseFloat(c.style.fontSize);nho=Math.min(nho,f);
            if(q.left<r.left-2||q.right>r.right+2||q.top<r.top-2||q.bottom>r.bottom+2||c.scrollWidth>c.clientWidth+6)ra.push('chu tran o '+bx+' sw'+c.scrollWidth+'/'+c.clientWidth+' '+Math.round(q.width)+'x'+Math.round(q.height)+' / '+Math.round(r.width)+'x'+Math.round(r.height));
            if(f<${co === 'phone' ? 13 : 15})ra.push('chu nho '+bx+' '+f);}}
        for(const e of L.querySelectorAll('.tt-khung')){const q=e.getBoundingClientRect();if(q.left<lop.left+4||q.right>lop.right-4||q.top<lop.top+20||q.bottom>lop.bottom-4)ra.push('khung tran '+k+'/'+b+'/k');for(const [id,r] of R)if(r.left<q.right-1&&q.left<r.right-1&&r.top<q.bottom-1&&q.top<r.bottom-1&&(r.left<q.left-1||r.right>q.right+1||r.top<q.top-1||r.bottom>q.bottom+1))ra.push('khoi cat khung '+k+'/'+b+'/'+id)}
        for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const a=R[i][1],c=R[j][1];if(a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1)ra.push('de nhau '+k+'/'+b+'/'+R[i][0]+'+'+R[j][0]);}
      }}
    L.dataset.kieu=goc;return {n,nho,ra,kind:S.nh.kind}})()`;
/** Canh hoi thoai: moi dong x cac phong cach */
export const doThoai = (co, kieu) => `(async()=>{const T=__cdAI.thoai,L=document.querySelector('.cd-lop[data-che-do="ai"]');if(!T)return {ra:['khong co canh hoi thoai']};
      const s=document.createElement('style');s.textContent='.cd-lop *{animation:none!important;transition:none!important}';document.head.append(s);
      const lop=L.getBoundingClientRect(),m=__cdAI.meo(),ra=[],goc=L.dataset.kieu;let nho=99,n=0,cao=0;const N=__lecture.beats().find(x=>x.kind==='kaiwa-run').data.length;
      for(const x of ${kieu ? JSON.stringify(kieu.map((id) => ({ id }))) : 'SenseiDaoDien.KIEU'}){L.dataset.kieu=x.id;await document.fonts.ready;T.xep();
        for(let i=N-1;i>=0;i--){T.toi(i);gsap.globalTimeline.getChildren(true,true,false).forEach(q=>{const e=q.targets()[0];if(e&&e.closest&&e.closest('.cd-lop'))q.progress(1)});n++;const tag=x.id+'/'+i;
          const B=L.querySelector('.ai-bong:not(.is-roi)').getBoundingClientRect(),q=L.querySelector('.ai-bong-chu').getBoundingClientRect(),A=[...L.querySelectorAll('.ai-nv:not(.is-roi)')].map(e=>e.getBoundingClientRect()),d=L.querySelector('.ai-bong-duoi').getBoundingClientRect(),D=L.querySelector('.ai-nv.is-dang').getBoundingClientRect();
          for(const [t2,e] of [['bong',B],...A.map((a,j)=>['nv'+j,a])]){if(e.left<lop.left-1||e.top<lop.top-1||e.right>lop.right+1||e.bottom>lop.bottom+1)ra.push('tran khung '+tag+t2);
            if(m&&e.right-lop.left>m.x+1&&e.bottom-lop.top>m.y+1)ra.push('de meo '+tag+t2)}
          if(q.top<B.top+3||q.bottom>B.bottom-3||L.querySelector('.ai-bong-chu').scrollWidth>q.width+2)ra.push('chu tran bong '+tag+' '+Math.round(q.height)+'/'+Math.round(B.height));
          A.forEach((a,j)=>{if(a.bottom>d.top+3)ra.push('nv de bong '+tag);A.slice(j+1).forEach(b=>{if(a.right>b.left+1)ra.push('nv de nhau '+tag)})});
          if(D.width<A[0].width-1||Math.abs((d.left+d.right-D.left-D.right)/2)>D.width*.3)ra.push('duoi bong lech '+tag+' '+Math.round((d.left+d.right-D.left-D.right)/2));
          const f=parseFloat(getComputedStyle(L.querySelector('.ai-bong-chu')).fontSize);nho=Math.min(nho,f);cao=Math.max(cao,D.width);}}
      L.dataset.kieu=goc;T.xep();T.toi(0);return {ra,nho,n,cao}})()`;
