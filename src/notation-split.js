// Roll notation, step 1 of the face-block tokenizer (PD-294.1): protect every top-level face block {...} before the formula text is lower-cased, stripped of spaces and split on + and -.
// A block may hold quoted labels ("Blue sky", "Later, maybe") with spaces, commas, + - and braces inside the quotes; its case must survive. Pure module, no DOM.

/** str -> {text, blocks} where text is str with each block body replaced by its index ("d6{memes}+2" -> "d6{0}+2") and blocks[i] is the original body (case, spaces and quotes kept; curly double quotes read as straight ones). Malformed braces are passed through untouched so the parser reports them exactly as before; only an unclosed quote inside a block is an {error}. */
export function splitBlocks(str){
  const s=String(str).replace(/[“”„‟]/g,'"');
  let text='', blocks=[], i=0;
  while(i<s.length){
    if(s[i]!=='{'){ text+=s[i++]; continue; }
    let j=i+1, inq=false, closed=false;
    for(;j<s.length;j++){ const c=s[j];
      if(c==='"') inq=!inq;
      else if(inq) continue;
      else if(c==='}'){ closed=true; break; }
      else if(c==='{') break;   // a block inside a block: not valid, leave the text as it is
    }
    if(inq&&j>=s.length) return {error:'A quote in the face block is not closed (every " needs a closing ")'};
    if(!closed){ text+=s.slice(i); return {text,blocks}; }    // unmatched or nested braces: pass the rest through for the old error
    blocks.push(s.slice(i+1,j)); text+='{'+(blocks.length-1)+'}'; i=j+1;
  }
  return {text,blocks};
}
