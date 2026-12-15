"""Verify explicit Production selection and mixed-PDF SSE framing offline."""
import asyncio
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
import ast
import json
import os
import sys

import numpy
import pymupdf
import certifi

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/"backend")]
tree=ast.parse((ROOT/"api/index.py").read_text())
tree.body.pop()  # Execute the factory without triggering module initialization.
module={"__file__":str(ROOT/"api/index.py")}
exec(compile(tree,"api/index.py","exec"),module)
factory=module["build_app"]

baseline={k:v for k,v in os.environ.items() if k not in
          {"VERCEL","VERCEL_ENV","VERCEL_PREVIEW","VERCEL_PRODUCTION","ASKMYDOCS_ENABLE_PRODUCTION"}}
for env in ({"VERCEL":"1","VERCEL_ENV":"production"},
            {"VERCEL_ENV":"preview"},{"VERCEL":"1","VERCEL_ENV":"development"}):
    with patch.dict(os.environ,baseline | env,clear=True):
        try:
            factory()
        except RuntimeError:
            pass
        else:
            raise AssertionError("Unsafe function runtime accepted")

from fastapi import FastAPI
from app.core.config import Settings
from app.services.layout import extract_structured_pages
from app.schemas.workspace import AskRequest

for target in ("preview","production"):
    env={"VERCEL":"1","VERCEL_ENV":target,"ASKMYDOCS_ENABLE_PRODUCTION":"1"}
    with patch.dict(os.environ,baseline | env,clear=True), patch.dict(sys.modules,{"app.main":SimpleNamespace(app=FastAPI())}):
        assert factory().routes[-1].name=="frontend"
        assert os.environ["VERCEL_PRODUCTION"]==str(target=="production").lower()
        assert os.environ["SSL_CERT_FILE"]==certifi.where()
print("PASS five fail-closed Python Function entry cases")

# Route framing and OCR are real. The provider, database and native FAISS are
# outside this offline check and are verified separately in hosted acceptance.
with patch.dict(sys.modules,{"faiss":SimpleNamespace()}):
    from app.api import conversations

def fixture():
    with pymupdf.open() as native, pymupdf.open() as mixed:
        mixed.new_page().insert_text((45,80),"Native page: the station manual is a synthetic test fixture.")
        page=native.new_page()
        for row in range(5):
            page.insert_text((45,80+36*row),"The Polaris station calibration code is 7319.",fontsize=16)
        raster=mixed.new_page()
        raster.insert_image(raster.rect,stream=page.get_pixmap(dpi=160).tobytes("png"))
        return mixed.tobytes()

pages=[]
settings=Settings(_env_file=None,ocr_tessdata_path=str(ROOT/"runtime_assets"))
document=extract_structured_pages(fixture(),5,ocr_settings=settings,ocr_report=pages)
assert [page["page"] for page in pages]==[2] and pages[0]["status"].startswith("recognized")
assert any("7319" in block.text for block in document[1])

class Session:
    def __enter__(self): return self
    def __exit__(self,*args): return False
class Request:
    app=SimpleNamespace(state=SimpleNamespace(db=Session))
    async def is_disconnected(self): return False
from uuid import uuid4
owner=uuid4()
doc=uuid4()
def deterministic_answer(body,request,user,db,**kw):
    assert user==owner and body.document_ids==[doc]
    kw["progress"]("Checking retrieved evidence")
    return SimpleNamespace(model_dump=lambda **_:{"answer":"7319","citations":[{"page":2,"document_id":str(doc)}]})
async def verify_stream():
    question=AskRequest(question="What is the Polaris station calibration code?",document_ids=[doc],tool="search")
    with patch.object(conversations,"answer_question",deterministic_answer):
        response=await conversations.stream(question,Request(),SimpleNamespace(id=owner))
        events=[part async for part in response.body_iterator]
    assert events[0].startswith("event: progress") and events[-1].startswith("event: final")
    assert json.loads(events[-1].split("data: ",1)[1])["citations"]==[{"page":2,"document_id":str(doc)}]
asyncio.run(verify_stream())
print("PASS mixed text/raster OCR and SSE framing with deterministic answer")