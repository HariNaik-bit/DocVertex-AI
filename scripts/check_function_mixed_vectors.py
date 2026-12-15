import os
from pathlib import Path
import sys

root=Path.cwd()
sys.path[:0]=[str(root/"backend"),str(root.parent/"windows-onnx-preflight")]
os.environ["HF_HUB_OFFLINE"]="1"
os.environ["HF_HOME"]=str(root.parent/"huggingface")
from app.rag.function_encoder import SentenceEncoder, MODEL, REVISION
import numpy as np
from sentence_transformers import SentenceTransformer
from evaluation.dataset import CASES, DOCUMENTS
print("Loaded evaluation fixture metadata", flush=True)
print("Fixture sizes:", len(CASES), len(DOCUMENTS), flush=True)
docs = [page for pages in DOCUMENTS.values() for page in pages]
queries = [case.question for case in CASES]
torch=SentenceTransformer(MODEL,revision=REVISION,device="cpu",trust_remote_code=False,local_files_only=True)
onnx=SentenceEncoder(MODEL,REVISION)
old_docs=torch.encode(docs,normalize_embeddings=True,show_progress_bar=False)
old_q=torch.encode(queries,normalize_embeddings=True,show_progress_bar=False)
new_q=onnx.encode(queries)
cos=np.sum(old_q*new_q,axis=1)
base=old_q@old_docs.T
mixed=new_q@old_docs.T
base_order=np.argsort(-base,axis=1,kind="stable")
mixed_order=np.argsort(-mixed,axis=1,kind="stable")
top1=float(np.mean(base_order[:,0]==mixed_order[:,0]))
top5=float(np.mean([len(set(a[:5])&set(b[:5]))/min(5,len(docs)) for a,b in zip(base_order,mixed_order)]))
print(f"Synthetic mixed runtime: docs={len(docs)} queries={len(queries)} min_cos={cos.min():.8f} max_score_delta={np.max(np.abs(base-mixed)):.8f} top1_agreement={top1:.4f} top5_overlap={top5:.4f}")
assert cos.min()>=0.9999 and top1>=0.98 and top5>=0.98
print("PASS mixed-runtime comparison against synthetic PyTorch vectors")
