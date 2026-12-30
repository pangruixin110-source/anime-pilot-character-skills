import unittest,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'skills/anime-pilot-qa/scripts'))
from check_comparison import check_render,check_runs

class Comparison(unittest.TestCase):
    def test_failed_shader(self):
        row=dict(v='72',gl=1282,errors=[],frames=342,mem=dict(textures=27))
        with self.assertRaises(ValueError):
            check_render(row,72)
        check_render(dict(row,gl=0,mem=dict(textures=163)),72)

    def test_runs(self):
        rows=[dict(width=w,height=h,period=t,fps=60,p95=17,interval=82)
              for w,h in [(2560,1440),(3840,2160)] for t in ['白天','黄昏','夜间']]
        data=dict(errors=[],gpu='test',runs=rows)
        self.assertFalse(check_runs(data)['above_60_observed'])
        rows[0]['fps']=130
        self.assertTrue(check_runs(data)['above_60_observed'])
        with self.assertRaises(ValueError):
            check_runs(dict(data,runs=rows[:-1]+rows[:1]))
        with self.assertRaises(ValueError):
            check_runs(dict(data,errors=['Shader Error']))

if __name__ == '__main__':
    unittest.main()
