// Loaded only when a card actually contains math, so most study sessions never download it.
import katex from 'katex'
import 'katex/contrib/mhchem' // \ce{...} and \pu{...} for chemistry
export default katex
