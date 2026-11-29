#version 120
varying vec3 vViewPos;
varying vec3 vNormal;
varying vec3 vObjPos;


void main()
{
    vViewPos = (gl_ModelViewMatrix * gl_Vertex).xyz;
    vObjPos = gl_Vertex.xyz;

    gl_Position = ftransform();
}