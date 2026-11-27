"""Vercel entrypoint, preserving the existing service module layout."""
import importlib.util
import sys
from pathlib import Path
directory = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('routesphere_optimizer', directory / '__init__.py', submodule_search_locations=[str(directory)])
module = importlib.util.module_from_spec(spec)
sys.modules['routesphere_optimizer'] = module
spec.loader.exec_module(module)
from routesphere_optimizer.main import app

__all__ = ['app']
