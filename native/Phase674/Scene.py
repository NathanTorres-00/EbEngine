"""Cornell-style metric fixture shared by the Metal and Cycles adapters."""
from math import sin,cos
def scene(kind='diffuse'):
    faces=[]
    white=(.72,.72,.72)
    def quad(a,b,c,d,color=white,mode=0):
        for tri in [(a,b,c),(a,c,d)]:
            faces.append(dict(points=tri,rgb=color,mode=mode))
    def box(x,z,w,h,depth,turn,mode):
        def v(i,j,k):
            a,b=w*(i-.5),depth*(k-.5)
            return (x+cos(turn)*a-sin(turn)*b,j*h,z+sin(turn)*a+cos(turn)*b)
        a,b,c,d=[v(i,0,k) for i,k in [(0,0),(1,0),(1,1),(0,1)]]
        e,f,g,l=[v(i,1,k) for i,k in [(0,0),(1,0),(1,1),(0,1)]]
        for face in [(a,e,f,b),(b,f,g,c),(c,g,l,d),(d,l,e,a),(e,l,g,f),(a,b,c,d)]:
            quad(*face,white,mode)
    quad((-1,0,0),(-1,0,2),(1,0,2),(1,0,0))
    quad((-1,2,0),(1,2,0),(1,2,2),(-1,2,2))
    quad((-1,0,2),(-1,2,2),(1,2,2),(1,0,2))
    quad((-1,0,0),(-1,2,0),(-1,2,2),(-1,0,2),(.66,.055,.032))
    quad((1,0,0),(1,0,2),(1,2,2),(1,2,0),(.046,.52,.09))
    quad((-.31,1.99,.69),(.31,1.99,.69),(.31,1.99,1.31),(-.31,1.99,1.31),(14,14,14),1)
    box(-.38,1.31,.65,1.18,.64,.29,dict(diffuse=0,mirror=2,glass=3,metal=4)[kind])
    box(.39,.69,.58,.57,.58,-.24,0)
    return faces
